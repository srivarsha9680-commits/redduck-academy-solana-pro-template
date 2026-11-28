import { Idl } from "@coral-xyz/anchor";
import { ProgramTestContext } from "solana-bankrun";
import { Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";

import idl from "../../target/idl/oracle_vault_vulnerable.json";
import {
  createMintAndFund,
  findPDA,
  initBankrun,
  oneToken,
  sendIxs,
} from "../helpers";

export interface VulnerableVaultFixture {
  context: ProgramTestContext;
  program: any;
  payer: Keypair;
  attacker: Keypair;
  allowlist: PublicKey;
  config: PublicKey;
  vault: PublicKey;
  mint: PublicKey;
  recipientTokens: PublicKey;
}

/** Start the original, intentionally vulnerable program as a separate Bankrun program. */
export const setupVulnerableVault = async (): Promise<VulnerableVaultFixture> => {
  const { context, program, accounts } = await initBankrun(idl as Idl);
  const payer = context.payer;
  const attacker = accounts[0];
  const config = findPDA(["config"], program)[0];
  const vault = findPDA(["vault"], program)[0];
  const { mint, ata: recipientTokens } = await createMintAndFund(
    context,
    payer,
    payer.publicKey,
    oneToken().muln(1_000_000),
  );

  const initializeIx = await program.methods
    .initialize()
    .accountsPartial({
      admin: payer.publicKey,
      config,
      mint,
      vault,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  await sendIxs(context, [payer], initializeIx);

  const depositIx = await program.methods
    .deposit(oneToken().muln(1_000))
    .accountsPartial({
      depositor: payer.publicKey,
      config,
      mint,
      depositorTokens: recipientTokens,
      vault,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  await sendIxs(context, [payer], depositIx);

  const allowlist = Keypair.generate();
  const createAllowlistIx = await program.methods
    .createAllowlist([attacker.publicKey])
    .accountsPartial({
      authority: payer.publicKey,
      allowlist: allowlist.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  await sendIxs(context, [payer, allowlist], createAllowlistIx);

  return {
    context,
    program,
    payer,
    attacker,
    allowlist: allowlist.publicKey,
    config,
    vault,
    mint,
    recipientTokens,
  };
};
