/**
 * scripts/init-mint.ts
 * One-shot script: calls initialize_mint on the rahat_token program for a
 * demo project. Prints the mint address for use in .env.
 *
 * Run:
 *   cd packages/solana/rahat-programs
 *   npx ts-node scripts/init-mint.ts
 */
import * as anchor from "@coral-xyz/anchor";
import { Program, AnchorProvider, web3 } from "@coral-xyz/anchor";
import { readFileSync } from "fs";
import { homedir } from "os";
import path from "path";

// ── Config ──────────────────────────────────────────────────────────────────
const PROGRAM_ID = new web3.PublicKey(
  "4hgYThNjcdixcwyjD9pewQCkmqtdbNAkKeeAmQ6RR9vh"
);
const RPC = "https://api.devnet.solana.com";

// Deterministic demo project ID (32 bytes, all zeros for demo)
const DEMO_PROJECT_ID = Buffer.alloc(32, 0);
DEMO_PROJECT_ID.write("DEMO_PROJECT_001", 0, "utf8");

// ── Load wallet ─────────────────────────────────────────────────────────────
const walletPath = path.join(homedir(), ".config/solana/id.json");
const secretKey = Uint8Array.from(JSON.parse(readFileSync(walletPath, "utf8")));
const keypair = web3.Keypair.fromSecretKey(secretKey);

async function main() {
  const connection = new web3.Connection(RPC, "confirmed");
  const wallet = new anchor.Wallet(keypair);
  const provider = new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  anchor.setProvider(provider);

  // Load IDL
  const idl = JSON.parse(
    readFileSync(
      path.join(__dirname, "../target/idl/rahat_token.json"),
      "utf8"
    )
  );

  const program = new Program(idl, provider);

  // Derive the mint keypair (fresh each run — use a fixed one for idempotency)
  const mintKeypair = web3.Keypair.generate();

  // Derive rahat_state PDA
  const [rahatStatePda] = web3.PublicKey.findProgramAddressSync(
    [Buffer.from("rahat_state"), DEMO_PROJECT_ID],
    PROGRAM_ID
  );

  console.log("Treasury (payer):", keypair.publicKey.toBase58());
  console.log("Mint keypair:    ", mintKeypair.publicKey.toBase58());
  console.log("RahatState PDA:  ", rahatStatePda.toBase58());
  console.log("Project ID:      ", DEMO_PROJECT_ID.toString("hex"));

  const tx = await (program.methods as any)
    .initializeMint(
      [...DEMO_PROJECT_ID] // project_id: [u8; 32]
    )
    .accounts({
      treasury: keypair.publicKey,
      mint: mintKeypair.publicKey,
      rahatState: rahatStatePda,
      systemProgram: web3.SystemProgram.programId,
      tokenProgram: new web3.PublicKey(
        "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
      ),
      rent: web3.SYSVAR_RENT_PUBKEY,
    })
    .signers([mintKeypair])
    .rpc();

  console.log("\n✅ initialize_mint succeeded");
  console.log("   Tx signature:", tx);
  console.log("   Mint address:", mintKeypair.publicKey.toBase58());
  console.log("\nAdd to apps/api/.env:");
  console.log(`RAHAT_MINT_ADDRESS=${mintKeypair.publicKey.toBase58()}`);
  console.log(
    `RAHAT_TOKEN_PROGRAM_ID=4hgYThNjcdixcwyjD9pewQCkmqtdbNAkKeeAmQ6RR9vh`
  );
  console.log(
    `INKIND_REGISTRY_PROGRAM_ID=6NaQrRo4M9zkcLgrxhs7r9mp3rbHnuMQK3jyMd9zDyeH`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
