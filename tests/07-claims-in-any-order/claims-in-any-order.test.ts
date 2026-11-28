import { assert } from "chai";
import { Keypair } from "@solana/web3.js";

import { oneToken, tokenBalance } from "../helpers";
import { ClaimsFixture, setupClaims } from "./fixture";
import { claim } from "./actions";

describe("07-claims-in-any-order", () => {
  let env: ClaimsFixture;

  beforeEach(async () => {
    env = await setupClaims();
  });

  const assertPaidTotal = async (expected: number) => {
    const amount = oneToken().muln(expected);
    assert.equal(
      (await tokenBalance(env.context, env.ownerTokens)).toString(),
      amount.toString(),
    );
    const device = await env.program.account.device.fetch(env.device);
    assert.equal(device.paid.toString(), amount.toString());
  };

  it("pays old then new cumulative totals", async () => {
    await claim(env, oneToken().muln(10));
    await claim(env, oneToken().muln(30));
    await assertPaidTotal(30);
  });

  it("pays new then old cumulative totals in either order", async () => {
    await claim(env, oneToken().muln(30));
    await claim(env, oneToken().muln(10));
    await assertPaidTotal(30);
  });

  it("does not pay a repeated total twice", async () => {
    const total = oneToken().muln(30);
    await claim(env, total);
    await claim(env, total);
    await assertPaidTotal(30);
  });

  it("rejects a claim signed by a different key", async () => {
    let failed = false;
    try {
      await claim(env, oneToken(), env.payer, env.payer);
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });

  it("rejects a valid oracle signature paired with a noncanonical instructions account", async () => {
    const total = oneToken();
    const beforeBalance = await tokenBalance(env.context, env.ownerTokens);
    let failed = false;
    try {
      await claim(
        env,
        total,
        env.payer,
        env.oracle,
        Keypair.generate().publicKey,
      );
    } catch {
      failed = true;
    }
    assert.isTrue(failed, "the canonical instructions sysvar address is required");
    assert.equal(
      (await tokenBalance(env.context, env.ownerTokens)).toString(),
      beforeBalance.toString(),
    );
    assert.equal(
      (await env.program.account.device.fetch(env.device)).paid.toString(),
      "0",
    );
  });
});
