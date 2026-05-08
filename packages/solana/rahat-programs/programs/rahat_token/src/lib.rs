use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{self, Mint, MintTo, Token, TokenAccount, Transfer},
};

declare_id!("4hgYThNjcdixcwyjD9pewQCkmqtdbNAkKeeAmQ6RR9vh");

// ─── Events ──────────────────────────────────────────────────────────────────

#[event]
pub struct MintEvent {
    pub treasury: Pubkey,
    pub beneficiary: Pubkey,
    pub amount: u64,
    pub inkind_id: String,
    pub timestamp: i64,
}

#[event]
pub struct RedemptionEvent {
    pub beneficiary: Pubkey,
    pub vendor: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

// ─── State ───────────────────────────────────────────────────────────────────

/// Per-project state account that tracks the treasury and mint.
/// PDA: seeds = [b"rahat_state", project_id]
#[account]
pub struct RahatState {
    /// The project identifier (UUID as bytes truncated to 32)
    pub project_id: [u8; 32],
    /// The treasury pubkey (signs mints/transfers)
    pub treasury: Pubkey,
    /// The RAHAT SPL token mint
    pub mint: Pubkey,
    /// Whether beneficiary redemptions are currently enabled
    pub redemption_enabled: bool,
    pub bump: u8,
}

impl RahatState {
    pub const LEN: usize = 8 + 32 + 32 + 32 + 1 + 1;
}

// ─── Program ─────────────────────────────────────────────────────────────────

#[program]
pub mod rahat_token {
    use super::*;

    /// Called once per project. Creates the RAHAT SPL mint and the on-chain
    /// state account.  The treasury keypair is the signer — it becomes the
    /// mint authority and freeze authority.
    pub fn initialize_mint(
        ctx: Context<InitializeMint>,
        project_id: [u8; 32],
    ) -> Result<()> {
        let state = &mut ctx.accounts.rahat_state;
        state.project_id = project_id;
        state.treasury = ctx.accounts.treasury.key();
        state.mint = ctx.accounts.mint.key();
        state.redemption_enabled = false;
        state.bump = ctx.bumps.rahat_state;

        msg!(
            "RahatToken: mint initialized. mint={} treasury={}",
            state.mint,
            state.treasury
        );
        Ok(())
    }

    /// Mint [amount] RAHAT tokens to a beneficiary's Associated Token Account.
    /// The treasury must sign.  The beneficiary's ATA is created if it does not
    /// already exist (init_if_needed).
    pub fn mint_to_beneficiary(
        ctx: Context<MintToBeneficiary>,
        amount: u64,
        inkind_id: String,
    ) -> Result<()> {
        require!(amount > 0, RahatError::ZeroAmount);

        let state = &ctx.accounts.rahat_state;
        require!(
            ctx.accounts.treasury.key() == state.treasury,
            RahatError::Unauthorized
        );

        let cpi_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.beneficiary_ata.to_account_info(),
                authority: ctx.accounts.treasury.to_account_info(),
            },
        );
        token::mint_to(cpi_ctx, amount)?;

        emit!(MintEvent {
            treasury: ctx.accounts.treasury.key(),
            beneficiary: ctx.accounts.beneficiary_wallet.key(),
            amount,
            inkind_id,
            timestamp: Clock::get()?.unix_timestamp,
        });

        msg!(
            "RahatToken: minted {} tokens to beneficiary {}",
            amount,
            ctx.accounts.beneficiary_wallet.key()
        );
        Ok(())
    }

    /// Transfer [amount] RAHAT tokens from a beneficiary's ATA to a vendor's ATA.
    /// The beneficiary must sign (server decrypts custodial key and signs).
    /// Requires redemption_enabled = true on the state account.
    pub fn transfer_to_vendor(
        ctx: Context<TransferToVendor>,
        amount: u64,
    ) -> Result<()> {
        require!(amount > 0, RahatError::ZeroAmount);

        let state = &ctx.accounts.rahat_state;
        require!(state.redemption_enabled, RahatError::RedemptionNotEnabled);

        let cpi_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.beneficiary_ata.to_account_info(),
                to: ctx.accounts.vendor_ata.to_account_info(),
                authority: ctx.accounts.beneficiary_wallet.to_account_info(),
            },
        );
        token::transfer(cpi_ctx, amount)?;

        emit!(RedemptionEvent {
            beneficiary: ctx.accounts.beneficiary_wallet.key(),
            vendor: ctx.accounts.vendor_wallet.key(),
            amount,
            timestamp: Clock::get()?.unix_timestamp,
        });

        msg!(
            "RahatToken: transferred {} tokens from beneficiary {} to vendor {}",
            amount,
            ctx.accounts.beneficiary_wallet.key(),
            ctx.accounts.vendor_wallet.key()
        );
        Ok(())
    }

    /// Toggle the redemption_enabled flag. Called by the treasury after a
    /// trigger fires and the activation phase goes ACTIVE.
    pub fn set_redemption_enabled(
        ctx: Context<SetRedemptionEnabled>,
        enabled: bool,
    ) -> Result<()> {
        let state = &mut ctx.accounts.rahat_state;
        require!(
            ctx.accounts.treasury.key() == state.treasury,
            RahatError::Unauthorized
        );
        state.redemption_enabled = enabled;
        msg!("RahatToken: redemption_enabled set to {}", enabled);
        Ok(())
    }
}

// ─── Contexts ─────────────────────────────────────────────────────────────────

#[derive(Accounts)]
#[instruction(project_id: [u8; 32])]
pub struct InitializeMint<'info> {
    /// The treasury keypair — pays for accounts and becomes mint authority.
    #[account(mut)]
    pub treasury: Signer<'info>,

    /// The RAHAT SPL token mint — created in this instruction.
    #[account(
        init,
        payer = treasury,
        mint::decimals = 0,
        mint::authority = treasury,
        mint::freeze_authority = treasury,
    )]
    pub mint: Account<'info, Mint>,

    /// On-chain state PDA for this project.
    #[account(
        init,
        payer = treasury,
        space = RahatState::LEN,
        seeds = [b"rahat_state", project_id.as_ref()],
        bump,
    )]
    pub rahat_state: Account<'info, RahatState>,

    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct MintToBeneficiary<'info> {
    /// Treasury keypair — must match state.treasury.
    #[account(mut)]
    pub treasury: Signer<'info>,

    /// The beneficiary's Solana wallet (custodial, server-held).
    /// CHECK: We only use this as an address for the ATA; no on-chain data read.
    pub beneficiary_wallet: UncheckedAccount<'info>,

    /// The RAHAT mint.
    #[account(mut)]
    pub mint: Account<'info, Mint>,

    /// Beneficiary's Associated Token Account — created if absent.
    #[account(
        init_if_needed,
        payer = treasury,
        associated_token::mint = mint,
        associated_token::authority = beneficiary_wallet,
    )]
    pub beneficiary_ata: Account<'info, TokenAccount>,

    /// On-chain state for this project.
    #[account(seeds = [b"rahat_state", &rahat_state.project_id], bump = rahat_state.bump)]
    pub rahat_state: Account<'info, RahatState>,

    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct TransferToVendor<'info> {
    /// Beneficiary keypair — server decrypts custodial key and signs.
    #[account(mut)]
    pub beneficiary_wallet: Signer<'info>,

    /// Vendor's non-custodial wallet.
    /// CHECK: Only used as ATA authority.
    pub vendor_wallet: UncheckedAccount<'info>,

    /// The RAHAT mint.
    pub mint: Account<'info, Mint>,

    /// Beneficiary's ATA (source of transfer).
    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = beneficiary_wallet,
    )]
    pub beneficiary_ata: Account<'info, TokenAccount>,

    /// Vendor's ATA (destination). Created if absent — treasury pays.
    #[account(
        init_if_needed,
        payer = treasury,
        associated_token::mint = mint,
        associated_token::authority = vendor_wallet,
    )]
    pub vendor_ata: Account<'info, TokenAccount>,

    /// Treasury pays for potential vendor ATA creation.
    #[account(mut)]
    pub treasury: Signer<'info>,

    /// On-chain state.
    #[account(seeds = [b"rahat_state", &rahat_state.project_id], bump = rahat_state.bump)]
    pub rahat_state: Account<'info, RahatState>,

    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct SetRedemptionEnabled<'info> {
    /// Treasury keypair — must match state.treasury.
    pub treasury: Signer<'info>,

    #[account(
        mut,
        seeds = [b"rahat_state", &rahat_state.project_id],
        bump = rahat_state.bump,
    )]
    pub rahat_state: Account<'info, RahatState>,
}

// ─── Errors ───────────────────────────────────────────────────────────────────

#[error_code]
pub enum RahatError {
    #[msg("Amount must be greater than zero")]
    ZeroAmount,
    #[msg("Signer is not the project treasury")]
    Unauthorized,
    #[msg("Redemption is not currently enabled for this project")]
    RedemptionNotEnabled,
}
