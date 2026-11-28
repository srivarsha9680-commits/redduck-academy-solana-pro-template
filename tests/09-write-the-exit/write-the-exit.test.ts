import { assert } from "chai";
import { getTime, oneToken, timeTravel, tokenBalance } from "../helpers";
import { RoundFixture, setupRounds } from "./fixture";
import { changeDex, join, openRound, refund, settle } from "./actions";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";

describe("09-write-the-exit", () => {
  let env: RoundFixture;

  beforeEach(async () => {
    env = await setupRounds();
  });

  it("pays the whole pot to the winner the executor names", async () => {
    const [alice, bob] = env.players;
    const deadline = (await getTime(env.context)) + 60n;
    await openRound(env, 1, deadline);
    await join(env, 1, alice, oneToken().muln(100));
    await join(env, 1, bob, oneToken().muln(50));

    await timeTravel(env.context, deadline);
    const before = await tokenBalance(env.context, bob.tokens);
    await settle(env, 1, bob);
    const after = await tokenBalance(env.context, bob.tokens);

    assert.equal((after - before).toString(), oneToken().muln(150).toString());
    const round = await env.program.account.round.fetch(env.round(1));
    assert.isTrue(round.settled);
    let refundFailed = false;
    try {
      await refund(env, 1, bob);
    } catch {
      refundFailed = true;
    }
    assert.isTrue(refundFailed);
  });

  it("lets a player refund an unsettled round and prevents later settlement", async () => {
    const [alice] = env.players;
    const deadline = (await getTime(env.context)) + 5n;
    await openRound(env, 2, deadline);
    await join(env, 2, alice, oneToken().muln(20));
    await timeTravel(env.context, deadline + 61n);

    const before = await tokenBalance(env.context, alice.tokens);
    await refund(env, 2, alice);
    const after = await tokenBalance(env.context, alice.tokens);
    assert.equal((after - before).toString(), oneToken().muln(20).toString());

    const round = await env.program.account.round.fetch(env.round(2));
    assert.isTrue(round.refundStarted);
    assert.equal(round.pot.toString(), "0");
    let settleFailed = false;
    try {
      await settle(env, 2, alice);
    } catch {
      settleFailed = true;
    }
    assert.isTrue(settleFailed);
  });

  it("refuses a refund before the round and refund delay have elapsed", async () => {
    const [alice] = env.players;
    const deadline = (await getTime(env.context)) + 120n;
    await openRound(env, 7, deadline);
    await join(env, 7, alice, oneToken().muln(12));
    const before = await tokenBalance(env.context, alice.tokens);

    let failed = false;
    try {
      await refund(env, 7, alice);
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
    assert.equal(
      (await tokenBalance(env.context, alice.tokens)).toString(),
      before.toString(),
    );
    const round = await env.program.account.round.fetch(env.round(7));
    assert.isFalse(round.refundStarted);
  });

  it("refuses to refund the same entry twice", async () => {
    const [alice] = env.players;
    const deadline = (await getTime(env.context)) + 1n;
    await openRound(env, 8, deadline);
    await join(env, 8, alice, oneToken().muln(15));
    await timeTravel(env.context, deadline + 61n);
    await refund(env, 8, alice);
    const afterFirstRefund = await tokenBalance(env.context, alice.tokens);

    let failed = false;
    try {
      await refund(env, 8, alice);
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
    assert.equal(
      (await tokenBalance(env.context, alice.tokens)).toString(),
      afterFirstRefund.toString(),
    );
  });

  it("schedules a swap venue change and activates it only after the delay", async () => {
    const newVenue = TOKEN_PROGRAM_ID;
    const configBefore = await env.program.account.config.fetch(env.config);
    assert.notEqual(configBefore.dexProgram.toBase58(), newVenue.toBase58());

    await changeDex(env, newVenue);
    const scheduled = await env.program.account.config.fetch(env.config);
    assert.equal(scheduled.dexProgram.toBase58(), configBefore.dexProgram.toBase58());
    assert.equal(scheduled.pendingDexProgram.toBase58(), newVenue.toBase58());

    let tooEarly = false;
    try {
      await changeDex(env, newVenue);
    } catch {
      tooEarly = true;
    }
    assert.isTrue(tooEarly);

    await timeTravel(
      env.context,
      BigInt(scheduled.dexChangeAfter.toString()) + 1n,
    );
    await changeDex(env, newVenue);
    const activated = await env.program.account.config.fetch(env.config);
    assert.equal(activated.dexProgram.toBase58(), newVenue.toBase58());
    assert.equal(activated.pendingDexProgram.toBase58(), "11111111111111111111111111111111");
  });
});
