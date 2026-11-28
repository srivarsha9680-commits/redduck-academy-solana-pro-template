use anchor_lang::prelude::*;
use anchor_spl::token::{transfer_checked, Mint, Token, TokenAccount, TransferChecked};

use crate::{Book, BookError, NONE};

#[derive(Accounts)]
pub struct PlaceOrder<'info> {
    pub owner: Signer<'info>,
    #[account(mut, seeds = [b"book"], bump = book.load()?.bump)]
    pub book: AccountLoader<'info, Book>,
    #[account(address = book.load()?.mint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, token::mint = mint, token::authority = owner)]
    pub owner_tokens: Account<'info, TokenAccount>,
    #[account(mut, seeds = [b"vault"], bump)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

/// Places an order using only the supplied insertion hint and its adjacent cell.
pub fn place_order(
    ctx: Context<PlaceOrder>,
    price: u64,
    size: u64,
    hint: Option<u16>,
) -> Result<()> {
    require!(size > 0, BookError::InvalidOrder);
    let (cell, after) = {
        let book = ctx.accounts.book.load()?;
        let cell = book.free_head;
        require!(cell != NONE, BookError::BookFull);

        let after = match hint {
            Some(index) => {
                require!(index != NONE, BookError::BadHint);
                index
            }
            None => NONE,
        };
        let next = if after == NONE {
            let head = book.head;
            if head != NONE {
                let head_cell = book.cells.get(head as usize).ok_or(BookError::BadHint)?;
                require!(head_cell.alive == 1 && head_cell.prev == NONE, BookError::BadHint);
                require!(head_cell.price < price, BookError::BadHint);
            }
            head
        } else {
            let hint_cell = book.cells.get(after as usize).ok_or(BookError::BadHint)?;
            require!(hint_cell.alive == 1 && hint_cell.price >= price, BookError::BadHint);
            let next = hint_cell.next;
            if next != NONE {
                let next_cell = book.cells.get(next as usize).ok_or(BookError::BadHint)?;
                require!(next_cell.alive == 1 && next_cell.prev == after, BookError::BadHint);
                require!(next_cell.price < price, BookError::BadHint);
            }
            next
        };
        (cell, after)
    };

    transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.owner_tokens.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.owner.to_account_info(),
            },
        ),
        size,
        ctx.accounts.mint.decimals,
    )?;

    let mut book = ctx.accounts.book.load_mut()?;
    require!(book.free_head == cell, BookError::BadHint);
    book.free_head = book.cells[cell as usize].next;

    link(&mut book, cell, after, ctx.accounts.owner.key(), price, size);
    Ok(())
}

/// Links `cell` into the list right after `after` (or at the head when `after` is NONE).
pub fn link(book: &mut Book, cell: u16, after: u16, owner: Pubkey, price: u64, size: u64) {
    let next = if after == NONE {
        book.head
    } else {
        book.cells[after as usize].next
    };
    let c = &mut book.cells[cell as usize];
    c.owner = owner;
    c.price = price;
    c.size = size;
    c.prev = after;
    c.next = next;
    c.alive = 1;
    if after == NONE {
        book.head = cell;
    } else {
        book.cells[after as usize].next = cell;
    }
    if next != NONE {
        book.cells[next as usize].prev = cell;
    }
}
