import { assert } from "chai";

import { oneToken, toBN, tokenBalance } from "../helpers";
import { BookFixture, findHint, listOrders, setupBook } from "./fixture";
import { cancelOrder, placeOrder } from "./actions";

describe("05-orderbook-with-local-checks", () => {
  let env: BookFixture;

  beforeEach(async () => {
    env = await setupBook();
  });

  it("inserts at the head, middle, and tail using neighbor hints", async () => {
    const [alice, bob, carol] = env.traders;
    await placeOrder(env, alice, toBN(30), oneToken(), null);
    await placeOrder(env, bob, toBN(10), oneToken(), 0);
    await placeOrder(env, carol, toBN(20), oneToken(), 0);
    const book = await env.readBook();
    assert.deepEqual(
      listOrders(book).map((cell) => book.cells[cell].price.toNumber()),
      [30, 20, 10],
    );
    assert.equal(
      (await tokenBalance(env.context, env.vault)).toString(),
      oneToken().muln(3).toString(),
    );
  });

  it("rejects a wrong hint", async () => {
    const [alice, bob] = env.traders;
    await placeOrder(env, alice, toBN(30), oneToken(), null);
    await placeOrder(env, bob, toBN(10), oneToken(), 0);
    let failed = false;
    try {
      await placeOrder(env, bob, toBN(20), oneToken(), 1);
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
    assert.equal(listOrders(await env.readBook()).length, 2);
  });

  it("rejects a hint made stale by a later insertion", async () => {
    const [alice, bob] = env.traders;
    await placeOrder(env, alice, toBN(100), oneToken(), null);
    await placeOrder(env, bob, toBN(60), oneToken(), 0);
    const staleHint = findHint(await env.readBook(), toBN(80));
    assert.equal(staleHint, 0);
    await placeOrder(env, alice, toBN(90), oneToken(), 0);
    let failed = false;
    try {
      await placeOrder(env, bob, toBN(80), oneToken(), staleHint);
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
  });

  it("cancels a middle order, relinks neighbors, and reuses its cell", async () => {
    const [alice, bob, carol] = env.traders;
    await placeOrder(env, alice, toBN(30), oneToken(), null);
    await placeOrder(env, bob, toBN(20), oneToken(), 0);
    await placeOrder(env, carol, toBN(10), oneToken(), 1);
    const before = await env.readBook();
    const middle = listOrders(before)[1];
    await cancelOrder(env, bob, middle);
    const afterCancel = await env.readBook();
    assert.deepEqual(
      listOrders(afterCancel).map((cell) => afterCancel.cells[cell].price.toNumber()),
      [30, 10],
    );
    await placeOrder(env, bob, toBN(25), oneToken(), 0);
    const afterReuse = await env.readBook();
    assert.equal(listOrders(afterReuse)[1], middle);
    assert.deepEqual(
      listOrders(afterReuse).map((cell) => afterReuse.cells[cell].price.toNumber()),
      [30, 25, 10],
    );
  });

  it("refuses a full book", async () => {
    const [alice] = env.traders;
    for (let i = 0; i < 64; i++) {
      const book = await env.readBook();
      await placeOrder(env, alice, toBN(1), oneToken(), findHint(book, toBN(1)));
    }
    let failed = false;
    try {
      await placeOrder(env, alice, toBN(1), oneToken(), findHint(await env.readBook(), toBN(1)));
    } catch {
      failed = true;
    }
    assert.isTrue(failed);
    assert.equal(listOrders(await env.readBook()).length, 64);
  });
});
