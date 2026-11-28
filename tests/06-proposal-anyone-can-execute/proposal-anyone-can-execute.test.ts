import { assert } from "chai";
import { Keypair, LAMPORTS_PER_SOL, SystemProgram } from "@solana/web3.js";

import { getTime, oneToken, sendIxs, tokenBalance, timeTravel } from "../helpers";
import { MultisigFixture, setupMultisig } from "./fixture";
import { approve, cancel, createProposal, execute, treasuryTransfer } from "./actions";

describe("06-proposal-anyone-can-execute", () => {
  let env: MultisigFixture;

  beforeEach(async () => {
    env = await setupMultisig();
  });

  it("executes an approved transfer from the treasury with the vault PDA signing", async () => {
    const [admin, bob] = env.members;
    const stranger = Keypair.generate();
    assert.isFalse(
      env.members.some((member) => member.publicKey.equals(stranger.publicKey)),
      "the newly generated executor is not one of the configured members",
    );
    assert.isNull(
      await env.context.banksClient.getAccount(stranger.publicKey),
      "the new keypair had no pre-existing account",
    );
    await sendIxs(
      env.context,
      [env.payer],
      SystemProgram.transfer({
        fromPubkey: env.payer.publicKey,
        toPubkey: stranger.publicKey,
        lamports: LAMPORTS_PER_SOL,
      }),
    );
    const bobTokens = env.memberTokens(bob.publicKey);
    const transfer = treasuryTransfer(env, bobTokens, oneToken().muln(50));

    await createProposal(env, 1, bob, transfer);
    await approve(env, 1, admin);
    await approve(env, 1, bob);

    const before = await tokenBalance(env.context, bobTokens);
    await execute(env, 1, stranger, transfer);
    const after = await tokenBalance(env.context, bobTokens);

    assert.equal((after - before).toString(), oneToken().muln(50).toString());
    const proposal = await env.program.account.proposal.fetch(env.proposal(1));
    assert.isTrue(proposal.executed);
  });

  it("refuses execution below the approval threshold", async () => {
    const [admin, bob] = env.members;
    const transfer = treasuryTransfer(env, env.memberTokens(bob.publicKey), oneToken());
    await createProposal(env, 2, bob, transfer);
    await approve(env, 2, admin);
    let failed = false;
    try {
      await execute(env, 2, env.stranger, transfer);
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });

  it("refuses a second execution", async () => {
    const [admin, bob] = env.members;
    const transfer = treasuryTransfer(env, env.memberTokens(bob.publicKey), oneToken());
    await createProposal(env, 3, bob, transfer);
    await approve(env, 3, admin);
    await approve(env, 3, bob);
    await execute(env, 3, env.stranger, transfer);
    let failed = false;
    try {
      await execute(env, 3, env.stranger, transfer);
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });

  it("refuses an altered remaining-account list", async () => {
    const [admin, bob] = env.members;
    const transfer = treasuryTransfer(env, env.memberTokens(bob.publicKey), oneToken());
    await createProposal(env, 4, bob, transfer);
    await approve(env, 4, admin);
    await approve(env, 4, bob);
    const wrong = [...transfer.keys];
    wrong[1] = { ...wrong[1], pubkey: env.memberTokens(admin.publicKey) };
    let failed = false;
    try {
      await execute(env, 4, env.stranger, transfer, [
        ...wrong.map((meta) => ({ ...meta, isSigner: false })),
        { pubkey: transfer.programId, isSigner: false, isWritable: false },
      ]);
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });

  it("lets the proposer cancel and recover the proposal account", async () => {
    const [, bob] = env.members;
    const transfer = treasuryTransfer(env, env.memberTokens(bob.publicKey), oneToken());
    await createProposal(env, 5, bob, transfer);
    await cancel(env, 5, bob);
    assert.isNull(await env.context.banksClient.getAccount(env.proposal(5)));
  });

  it("lets anyone close an expired proposal", async () => {
    const [, bob] = env.members;
    const transfer = treasuryTransfer(env, env.memberTokens(bob.publicKey), oneToken());
    await createProposal(env, 6, bob, transfer, 1);
    const now = await getTime(env.context);
    await timeTravel(env.context, now + 2n);
    await cancel(env, 6, env.stranger);
    assert.isNull(await env.context.banksClient.getAccount(env.proposal(6)));
  });
});
