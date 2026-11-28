import { assert } from "chai";
import { Ed25519Program, Keypair, PublicKey } from "@solana/web3.js";

import { oneToken, sendIxs, tokenBalance } from "../helpers";
import { VaultFixture, setupVault } from "./fixture";
import { withdraw, withdrawalMessage } from "./actions";

describe("02-find-the-root-of-trust", () => {
  let env: VaultFixture;

  beforeEach(async () => {
    env = await setupVault();
  });

  it("pays out a withdrawal the oracle signed", async () => {
    const config = await env.program.account.config.fetch(env.config);
    assert.deepEqual(config.oracleKeys.map((key) => key.toBase58()), [
      env.oracle.publicKey.toBase58(),
    ]);
    const before = await tokenBalance(env.context, env.payerTokens);
    await withdraw(env, oneToken().muln(100), env.payerTokens);
    const after = await tokenBalance(env.context, env.payerTokens);

    assert.equal((after - before).toString(), oneToken().muln(100).toString());
    assert.equal(
      (await tokenBalance(env.context, env.vault)).toString(),
      oneToken().muln(900).toString(),
    );
  });

  it("rejects an ordinary account instead of the instructions sysvar", async () => {
    let failed = false;
    try {
      await withdraw(env, oneToken(), env.payerTokens, env.oracle, env.payer.publicKey);
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });

  it("blocks the forged-sysvar exploit that worked before the fix", async () => {
    // Before the fix, every caller-selected input passed: this allowlist contains
    // the attacker's key, and the fake sysvar below names that key and the exact
    // withdrawal message. The transaction also carries the valid Ed25519 check.
    // The vulnerable handler would accept those inputs; the fixed handler rejects
    // the fake sysvar address before reading it.
    const attacker = Keypair.generate();
    const attackerAllowlist = Keypair.generate();
    const allowlistIx = await env.program.methods
      .createAllowlist([attacker.publicKey])
      .accountsPartial({
        authority: env.payer.publicKey,
        allowlist: attackerAllowlist.publicKey,
      })
      .instruction();
    await sendIxs(env.context, [env.payer, attackerAllowlist], allowlistIx);
    const callerAllowlist = await env.program.account.allowlist.fetch(
      attackerAllowlist.publicKey,
    );
    assert.deepEqual(callerAllowlist.keys.map((key) => key.toBase58()), [
      attacker.publicKey.toBase58(),
    ]);
    const amount = oneToken();
    const message = withdrawalMessage(env.vault, env.payerTokens, amount);
    const forgedEd25519 = Ed25519Program.createInstructionWithPrivateKey({
      privateKey: attacker.secretKey,
      message,
    });
    const fakeInstructions = Keypair.generate();
    const ixData = Buffer.from(forgedEd25519.data);
    const publicKeyOffset = ixData.readUInt16LE(6);
    const messageOffset = ixData.readUInt16LE(10);
    const messageSize = ixData.readUInt16LE(12);
    assert.equal(
      new PublicKey(ixData.subarray(publicKeyOffset, publicKeyOffset + 32)).toBase58(),
      attacker.publicKey.toBase58(),
    );
    assert.deepEqual(
      ixData.subarray(messageOffset, messageOffset + messageSize),
      message,
    );
    const fakeSysvarData = Buffer.alloc(2 + 2 + 2 + 32 + 2 + ixData.length);
    let offset = 0;
    fakeSysvarData.writeUInt16LE(1, offset); // one instruction
    offset += 2;
    fakeSysvarData.writeUInt16LE(4, offset); // instruction starts after header
    offset += 2;
    fakeSysvarData.writeUInt16LE(0, offset); // no accounts
    offset += 2;
    forgedEd25519.programId.toBuffer().copy(fakeSysvarData, offset);
    offset += 32;
    fakeSysvarData.writeUInt16LE(ixData.length, offset);
    offset += 2;
    ixData.copy(fakeSysvarData, offset);

    env.context.setAccount(fakeInstructions.publicKey, {
      lamports: 1_000_000,
      data: fakeSysvarData,
      owner: PublicKey.default,
      executable: false,
    });

    const vaultBefore = await tokenBalance(env.context, env.vault);
    let failed = false;
    try {
      await withdraw(
        env,
        amount,
        env.payerTokens,
        attacker,
        fakeInstructions.publicKey,
        message,
        attackerAllowlist.publicKey,
      );
    } catch {
      failed = true;
    }
    assert.isTrue(failed, "a forged instructions account must be rejected");
    assert.equal(
      (await tokenBalance(env.context, env.vault)).toString(),
      vaultBefore.toString(),
    );
  });

  it("rejects a valid signature from a key absent from the config PDA", async () => {
    let failed = false;
    try {
      await withdraw(env, oneToken(), env.payerTokens, Keypair.generate());
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });

  it("rejects a signature over a different withdrawal message", async () => {
    const wrongMessage = withdrawalMessage(
      env.vault,
      Keypair.generate().publicKey,
      oneToken(),
    );
    let failed = false;
    try {
      await withdraw(env, oneToken(), env.payerTokens, env.oracle, undefined, wrongMessage);
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });
});
