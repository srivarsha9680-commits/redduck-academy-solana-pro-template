# Solution: Find the root of trust

## The chain before the fix

`withdraw` depends on two facts before it transfers tokens:

1. The instructions account contains the Ed25519 verification instruction for this transaction.
2. The public key named by that instruction is authorized to approve withdrawals.

Originally, both facts came from caller-selected inputs. The handler passed the supplied instructions account to `load_instruction_unchecked`, which decoded bytes without checking the account address. It then compared the decoded public key with a caller-created allowlist. `create_allowlist` was permissionless, so an attacker could put their own key in a program-owned allowlist. Program ownership proved that the program wrote the account; it did not prove that its contents were authorized.

An attacker could therefore create an allowlist with their key, encode an Ed25519 instruction for their key and the exact withdrawal message in an ordinary account, and pass that account as `instructions`. Parsing those bytes did not prove that Solana's Ed25519 program had verified a signature. The key and message checks could both pass while the vault paid out.

## The chain after the fix

The `config` account is the root for authorization. It is derived from `[b"config"]` under this program ID, and initialization creates it at that deterministic address exactly once. The admin's initialization argument is copied into `config.oracle_keys`; after initialization there is no instruction that accepts a replacement key list. `withdraw` has no allowlist argument and reads only the key list stored in the config PDA. The permissionless legacy `create_allowlist` instruction and `Allowlist` account were removed, so the caller has no allowlist account to provide to a vault instruction.

Before the handler runs, Anchor checks that the supplied `config` is the `[b"config"]` PDA using its stored bump. `withdraw` also constrains the mint to `config.mint`, and its vault is the `[b"vault"]` PDA. The `instructions` account has an address constraint equal to `sysvar::instructions::ID`. Anchor evaluates account constraints before entering the handler, so the handler cannot read a caller-chosen account as instruction data.

Once that address check passes, `withdraw` reads instruction zero, explicitly checks that its program ID is Solana's Ed25519 precompile, parses the instruction, and requires its public key to be in `config.oracle_keys`. It builds the expected message from the vault, recipient token account, and requested amount, then requires the parsed signed message to match byte for byte. Only after these checks does it transfer tokens with the config PDA as the token authority.

## One root for every instruction

`initialize` creates the config PDA. `deposit` requires that same PDA and uses the mint recorded in it. `withdraw` requires that same PDA and uses its oracle keys and mint. No vault instruction accepts a caller-provided key list as an authorization source, so the same deterministic account anchors the vault's configuration across the flow.

## Security tests

The happy-path test confirms that the oracle keys read from the canonical config PDA authorize a matching withdrawal. Negative tests cover an ordinary account instead of the canonical sysvar, a non-Ed25519 instruction at index zero, a valid Ed25519 signature from a key absent from the config PDA, and a registered oracle signing a different withdrawal message. The exploit regression serializes the legacy program-owned allowlist account and fake sysvar bytes, asserts that the vulnerable key and message checks would pass, then confirms the fixed address check rejects the transaction before the vault balance changes.
