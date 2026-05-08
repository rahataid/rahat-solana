/**
 * src/solana/anchor.service.ts
 *
 * Singleton that holds initialised Anchor Program instances for
 * rahat_token and inkind_registry, loaded from the deployed devnet programs.
 */
import { Injectable, Logger, OnModuleInit } from '@nestjs/common'
import * as anchor from '@coral-xyz/anchor'
import { AnchorProvider, Program, web3 } from '@coral-xyz/anchor'
import { readFileSync } from 'fs'
import { homedir } from 'os'
import path from 'path'

@Injectable()
export class AnchorService implements OnModuleInit {
  private readonly logger = new Logger(AnchorService.name)

  rahatTokenProgram!: Program
  inkindRegistryProgram!: Program
  provider!: AnchorProvider
  treasury!: web3.Keypair

  onModuleInit() {
    const rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com'
    const keypairPath =
      process.env.TREASURY_KEYPAIR_PATH ||
      path.join(homedir(), '.config/solana/id.json')

    const secretKey = Uint8Array.from(
      JSON.parse(readFileSync(keypairPath, 'utf8')),
    )
    this.treasury = web3.Keypair.fromSecretKey(secretKey)

    const connection = new web3.Connection(rpcUrl, 'confirmed')
    const wallet = new anchor.Wallet(this.treasury)
    this.provider = new AnchorProvider(connection, wallet, {
      commitment: 'confirmed',
    })
    anchor.setProvider(this.provider)

    const tokenIdl = JSON.parse(
      readFileSync(
        path.join(__dirname, 'rahat_token.idl.json'),
        'utf8',
      ),
    )
    const inkindIdl = JSON.parse(
      readFileSync(
        path.join(__dirname, 'inkind_registry.idl.json'),
        'utf8',
      ),
    )

    this.rahatTokenProgram = new Program(tokenIdl, this.provider)
    this.inkindRegistryProgram = new Program(inkindIdl, this.provider)

    this.logger.log(
      `AnchorService ready. Token: ${process.env.RAHAT_TOKEN_PROGRAM_ID}  InKind: ${process.env.INKIND_REGISTRY_PROGRAM_ID}`,
    )
  }
}
