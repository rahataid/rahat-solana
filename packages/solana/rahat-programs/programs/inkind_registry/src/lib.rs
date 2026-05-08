use anchor_lang::prelude::*;

declare_id!("6NaQrRo4M9zkcLgrxhs7r9mp3rbHnuMQK3jyMd9zDyeH");

// ─── Events ──────────────────────────────────────────────────────────────────

#[event]
pub struct InKindAssignedEvent {
    pub project_id: [u8; 32],
    pub inkind_id: [u8; 32],
    pub group_id: [u8; 32],
    pub beneficiary_count: u32,
    pub total_tokens: u64,
    pub timestamp: i64,
}

// ─── State ───────────────────────────────────────────────────────────────────

/// On-chain record of a group inkind assignment.
/// PDA: seeds = [b"inkind", project_id, inkind_id, group_id]
///
/// One record per (project, inkind, group) triple. If the same inkind is
/// assigned to the same group again (re-assignment), the record is updated
/// in place via the `update_assignment` instruction.
#[account]
pub struct InKindRecord {
    pub project_id: [u8; 32],
    pub inkind_id: [u8; 32],
    pub group_id: [u8; 32],
    /// UTF-8 name of the inkind item, padded to 64 bytes.
    pub inkind_name: [u8; 64],
    pub beneficiary_count: u32,
    pub total_tokens: u64,
    pub assigned_at: i64,
    pub updated_at: i64,
    pub bump: u8,
}

impl InKindRecord {
    pub const LEN: usize = 8    // discriminator
        + 32  // project_id
        + 32  // inkind_id
        + 32  // group_id
        + 64  // inkind_name
        + 4   // beneficiary_count
        + 8   // total_tokens
        + 8   // assigned_at
        + 8   // updated_at
        + 1;  // bump
}

// ─── Program ─────────────────────────────────────────────────────────────────

#[program]
pub mod inkind_registry {
    use super::*;

    /// Record a new group inkind assignment on-chain.
    /// Called by the server (treasury signs) whenever `assignToGroups` runs.
    pub fn assign(
        ctx: Context<AssignInKind>,
        project_id: [u8; 32],
        inkind_id: [u8; 32],
        group_id: [u8; 32],
        inkind_name: [u8; 64],
        beneficiary_count: u32,
        total_tokens: u64,
    ) -> Result<()> {
        require!(beneficiary_count > 0, RegistryError::ZeroBeneficiaries);
        require!(total_tokens > 0, RegistryError::ZeroTokens);

        let record = &mut ctx.accounts.inkind_record;
        let now = Clock::get()?.unix_timestamp;

        record.project_id = project_id;
        record.inkind_id = inkind_id;
        record.group_id = group_id;
        record.inkind_name = inkind_name;
        record.beneficiary_count = beneficiary_count;
        record.total_tokens = total_tokens;
        record.assigned_at = now;
        record.updated_at = now;
        record.bump = ctx.bumps.inkind_record;

        emit!(InKindAssignedEvent {
            project_id,
            inkind_id,
            group_id,
            beneficiary_count,
            total_tokens,
            timestamp: now,
        });

        msg!(
            "InKindRegistry: assigned inkind to group. beneficiaries={} tokens={}",
            beneficiary_count,
            total_tokens
        );
        Ok(())
    }

    /// Update an existing record (e.g. beneficiary count changed after re-import).
    pub fn update_assignment(
        ctx: Context<UpdateInKind>,
        beneficiary_count: u32,
        total_tokens: u64,
    ) -> Result<()> {
        require!(beneficiary_count > 0, RegistryError::ZeroBeneficiaries);
        require!(total_tokens > 0, RegistryError::ZeroTokens);

        let record = &mut ctx.accounts.inkind_record;
        record.beneficiary_count = beneficiary_count;
        record.total_tokens = total_tokens;
        record.updated_at = Clock::get()?.unix_timestamp;

        msg!(
            "InKindRegistry: updated record. new_beneficiaries={} new_tokens={}",
            beneficiary_count,
            total_tokens
        );
        Ok(())
    }
}

// ─── Contexts ─────────────────────────────────────────────────────────────────

#[derive(Accounts)]
#[instruction(
    project_id: [u8; 32],
    inkind_id: [u8; 32],
    group_id: [u8; 32],
)]
pub struct AssignInKind<'info> {
    /// Treasury keypair — pays for the record account.
    #[account(mut)]
    pub treasury: Signer<'info>,

    #[account(
        init,
        payer = treasury,
        space = InKindRecord::LEN,
        seeds = [b"inkind", project_id.as_ref(), inkind_id.as_ref(), group_id.as_ref()],
        bump,
    )]
    pub inkind_record: Account<'info, InKindRecord>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateInKind<'info> {
    /// Treasury keypair — authority check.
    pub treasury: Signer<'info>,

    #[account(
        mut,
        seeds = [
            b"inkind",
            &inkind_record.project_id,
            &inkind_record.inkind_id,
            &inkind_record.group_id,
        ],
        bump = inkind_record.bump,
    )]
    pub inkind_record: Account<'info, InKindRecord>,
}

// ─── Errors ───────────────────────────────────────────────────────────────────

#[error_code]
pub enum RegistryError {
    #[msg("Beneficiary count must be greater than zero")]
    ZeroBeneficiaries,
    #[msg("Total tokens must be greater than zero")]
    ZeroTokens,
}
