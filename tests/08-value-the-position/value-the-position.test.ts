import { assert } from "chai";

import { getTime, oneToken, timeTravel, tokenBalance } from "../helpers";
import { MarketFixture, setupMarket } from "./fixture";
import { borrow, deposit, liquidate } from "./actions";

describe("08-value-the-position", () => {
  let env: MarketFixture;

  beforeEach(async () => {
    env = await setupMarket();
  });

  it("borrows against deposited collateral", async () => {
    await env.setPrices([150, 1], [1, 0.001]);
    await deposit(env, oneToken().muln(10));

    const before = await tokenBalance(env.context, env.payerDebt);
    await borrow(env, oneToken().muln(1_000));
    const after = await tokenBalance(env.context, env.payerDebt);

    assert.equal((after - before).toString(), oneToken().muln(1_000).toString());
    const position = await env.program.account.position.fetch(
      env.position(env.payer.publicKey),
    );
    assert.equal(position.collateral.toString(), oneToken().muln(10).toString());
    assert.equal(position.debt.toString(), oneToken().muln(1_000).toString());
  });

  it("rejects a stale oracle price", async () => {
    await env.setPrices([150, 1], [1, 0.001], 61);
    await deposit(env, oneToken().muln(10));
    let failed = false;
    try {
      await borrow(env, oneToken());
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });

  it("uses the harmful ends of wide confidence bands", async () => {
    await env.setPrices([150, 80], [1, 0.2]);
    await deposit(env, oneToken().muln(10));
    let failed = false;
    try {
      await borrow(env, oneToken().muln(1_000));
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });

  it("does not lend against a short collateral price spike", async () => {
    await env.setPrices([150, 1], [1, 0.001]);
    await deposit(env, oneToken().muln(10));
    await borrow(env, oneToken().muln(1_000));
    await env.setPrices([300, 1], [1, 0.001]);
    await timeTravel(env.context, (await getTime(env.context)) + 1n);
    let failed = false;
    try {
      await borrow(env, oneToken().muln(200));
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });

  it("allows a position between the borrow and liquidation lines, then liquidates below the looser line", async () => {
    await env.setPrices([150, 1], [1, 0.001]);
    await deposit(env, oneToken().muln(10));
    await borrow(env, oneToken().muln(1_000));

    await env.setPrices([120, 1], [1, 0.001]);
    let borrowFailed = false;
    try {
      await borrow(env, oneToken());
    } catch {
      borrowFailed = true;
    }
    assert.isTrue(borrowFailed);

    await liquidate(env, env.payer.publicKey).then(
      () => assert.fail("position between the thresholds must not be liquidatable"),
      () => undefined,
    );

    await env.setPrices([100, 1], [1, 0.001]);
    const before = await tokenBalance(env.context, env.liquidatorCollateral);
    await liquidate(env, env.payer.publicKey);
    const after = await tokenBalance(env.context, env.liquidatorCollateral);
    assert.equal(
      (after - before).toString(),
      oneToken().muln(10).toString(),
    );
    const position = await env.program.account.position.fetch(
      env.position(env.payer.publicKey),
    );
    assert.equal(position.debt.toString(), "0");
    assert.equal(position.collateral.toString(), "0");
  });
});
