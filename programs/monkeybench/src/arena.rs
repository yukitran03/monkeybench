//! The arena's scoring. packages/chain/src/arena.ts computes the same numbers; both are pinned by
//! packages/chain/test/arena-vector.json.

use anchor_lang::prelude::*;
use solana_sha256_hasher::hashv;

use crate::{
    constants::{ENTRY_TAG, MAX_TOKENS, MONKEYS, MONKEY_TAG, P_MAX},
    error::MonkeybenchError,
};

/// sha256("mb1:entry:v1" ‖ t (i64 LE) ‖ entrant ‖ n (u8) ‖ ps (u16 LE each) ‖ salt). `ps` holds
/// at most MAX_TOKENS values.
pub fn commitment(t: i64, entrant: &Pubkey, ps: &[u16], salt: &[u8; 32]) -> [u8; 32] {
    let _ = (t, entrant, ps, salt, ENTRY_TAG);
    todo!()
}

/// Bit i is set when token i went up: exit/entry − 1 > cost. A void token carries prices 0 and 0;
/// a live one carries finite prices above 0.
pub fn up_mask(n: usize, entry: &[f64], exit: &[f64], cost: &[f64], void_mask: u16) -> Result<u16> {
    let _ = (n, entry, exit, cost, void_mask, MonkeybenchError::BadPrice);
    todo!()
}

/// sha256("mb1:monkeys:v1" ‖ t (i64 LE) ‖ n (u8) ‖ entry (f64 LE each) ‖ exit ‖ void_mask (u16 LE)).
pub fn monkey_seed(t: i64, entry: &[f64], exit: &[f64], void_mask: u16) -> [u8; 32] {
    let _ = (t, entry, exit, void_mask, MONKEY_TAG);
    todo!()
}

/// Brier of one call in 1e-8 units: (P − Y)², Y = 10000 when the token went up, else 0.
pub fn squared_error(p: u16, up: bool) -> u64 {
    let _ = (p, up, P_MAX);
    todo!()
}

/// How the monkeys compare with the team: this hour alone, and on the scorecard's totals.
#[derive(Default, Clone, Copy, Debug, PartialEq, Eq)]
pub struct Counts {
    pub worse_hour: u16,
    pub tied_hour: u16,
    pub worse: u16,
    pub tied: u16,
}

/// Runs the 1,000 monkeys over the scored tokens and adds each monkey's hour to `totals`.
/// `new_sum` is the team's Brier sum after this hour.
pub fn score_into(
    ps: &[u16],
    ups: &[bool],
    seed: &[u8; 32],
    brier_hour: u64,
    new_sum: u64,
    totals: &mut [u64; MONKEYS],
) -> Counts {
    let _ = (ps, ups, seed, brier_hour, new_sum, totals, MAX_TOKENS);
    todo!()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hex(bytes: &[u8]) -> String {
        bytes.iter().map(|b| format!("{b:02x}")).collect()
    }

    const ENTRY1: [f64; 5] = [1.0, 2.0, 0.0, 3.0, 2.0];
    const EXIT1: [f64; 5] = [1.02, 1.99, 0.0, 3.3, 2.01];
    const T: i64 = 1_796_623_200;

    fn cost1() -> [f64; 5] {
        [0.005, 0.005, 0.005, 0.2, 2.01 / 2.0 - 1.0]
    }

    #[test]
    fn commitment_matches_the_golden_vector() {
        let entrant = pubkey!("GmaDrppBC7P5ARKV8g3djiwP89vz1jLK23V2GBjuAEGB");
        assert_eq!(
            hex(&commitment(T, &entrant, &[7000, 3000, 5000, 4000, 6500], &[7; 32])),
            "a91347db94c78fe78cadca83ecf770b24dc07145fd963634392a8158e16730b5"
        );
    }

    #[test]
    fn up_mask_follows_settle_call_including_ret_equal_to_cost() {
        assert_eq!(up_mask(5, &ENTRY1, &EXIT1, &cost1(), 0b00100).unwrap(), 0b00001);
        assert!(up_mask(5, &ENTRY1, &EXIT1, &cost1(), 0b100100).is_err());
        let mut priced_void = EXIT1;
        priced_void[2] = 1.0;
        assert!(up_mask(5, &ENTRY1, &priced_void, &cost1(), 0b00100).is_err());
    }

    #[test]
    fn monkey_seeds_match_the_golden_vector() {
        assert_eq!(
            hex(&monkey_seed(T, &ENTRY1, &EXIT1, 0b00100)),
            "257640b38d60e7fab0c0dfcadd07b3c70912a0e6d4fc8f4eb9dd7af9c54256a3"
        );
        let entry2 = [1.0, 1.1, 1.2, 1.3, 1.4, 0.0, 1.6, 1.7, 1.8, 1.9];
        let exit2 = [1.03, 1.133, 1.188, 1.287, 1.442, 0.0, 1.584, 1.751, 1.782, 1.957];
        assert_eq!(
            hex(&monkey_seed(T + 3600, &entry2, &exit2, 0b0000100000)),
            "ff22e9c93678f3a3c364e5016487d1f3dea8486b8bc083f17eabba669d9c9b7c"
        );
    }

    #[test]
    fn monkeys_match_the_golden_first_hour() {
        // Scored tokens 0, 1, 3, 4; only token 0 went up.
        let ps = [7000, 3000, 4000, 6500];
        let ups = [true, false, false, false];
        let brier: u64 = ps.iter().zip(ups).map(|(p, up)| squared_error(*p, up)).sum();
        assert_eq!(brier, 76_250_000);
        let seed = monkey_seed(T, &ENTRY1, &EXIT1, 0b00100);
        let mut totals = [0u64; MONKEYS];
        let counts = score_into(&ps, &ups, &seed, brier, brier, &mut totals);
        assert_eq!(totals[..3], [76_250_000, 76_250_000, 86_250_000]);
        assert_eq!(counts, Counts { worse_hour: 740, tied_hour: 260, worse: 740, tied: 260 });
    }

    #[test]
    fn one_scored_token_gives_every_monkey_the_teams_score() {
        let mut totals = [0u64; MONKEYS];
        let counts = score_into(&[7000], &[true], &[0xab; 32], 9_000_000, 9_000_000, &mut totals);
        assert!(totals.iter().all(|t| *t == 9_000_000));
        assert_eq!(counts.tied, 1000);
    }
}
