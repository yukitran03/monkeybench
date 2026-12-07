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
    let mut p_bytes = [0u8; 2 * MAX_TOKENS];
    for (i, p) in ps.iter().enumerate() {
        p_bytes[2 * i..2 * i + 2].copy_from_slice(&p.to_le_bytes());
    }
    hashv(&[
        ENTRY_TAG,
        &t.to_le_bytes(),
        entrant.as_ref(),
        &[ps.len() as u8],
        &p_bytes[..2 * ps.len()],
        salt,
    ])
    .to_bytes()
}

/// Bit i is set when token i went up: exit/entry − 1 > cost. A void token carries prices 0 and 0;
/// a live one carries finite prices above 0.
pub fn up_mask(n: usize, entry: &[f64], exit: &[f64], cost: &[f64], void_mask: u16) -> Result<u16> {
    require!(
        n <= MAX_TOKENS && entry.len() == n && exit.len() == n && cost.len() >= n,
        MonkeybenchError::BadPrice
    );
    require!(void_mask >> n == 0, MonkeybenchError::BadPrice);
    let mut mask = 0u16;
    for i in 0..n {
        if (void_mask >> i) & 1 == 1 {
            // Exactly +0.0: -0.0 compares equal but hashes differently, which would let the
            // poster choose between monkey seeds.
            require!(
                entry[i].to_bits() == 0 && exit[i].to_bits() == 0,
                MonkeybenchError::BadPrice
            );
            continue;
        }
        require!(
            entry[i].is_finite() && entry[i] > 0.0 && exit[i].is_finite() && exit[i] > 0.0,
            MonkeybenchError::BadPrice
        );
        if exit[i] / entry[i] - 1.0 > cost[i] {
            mask |= 1 << i;
        }
    }
    Ok(mask)
}

/// sha256("mb1:monkeys:v1" ‖ t (i64 LE) ‖ n (u8) ‖ entry (f64 LE each) ‖ exit ‖ void_mask (u16 LE)).
pub fn monkey_seed(t: i64, entry: &[f64], exit: &[f64], void_mask: u16) -> [u8; 32] {
    let n = entry.len().min(MAX_TOKENS);
    let mut entry_bytes = [0u8; 8 * MAX_TOKENS];
    let mut exit_bytes = [0u8; 8 * MAX_TOKENS];
    for i in 0..n {
        entry_bytes[8 * i..8 * i + 8].copy_from_slice(&entry[i].to_le_bytes());
        exit_bytes[8 * i..8 * i + 8].copy_from_slice(&exit[i].to_le_bytes());
    }
    hashv(&[
        MONKEY_TAG,
        &t.to_le_bytes(),
        &[n as u8],
        &entry_bytes[..8 * n],
        &exit_bytes[..8 * n],
        &void_mask.to_le_bytes(),
    ])
    .to_bytes()
}

/// Brier of one call in 1e-8 units: (P − Y)², Y = 10000 when the token went up, else 0.
pub fn squared_error(p: u16, up: bool) -> u64 {
    let y = if up { P_MAX as i64 } else { 0 };
    let d = p as i64 - y;
    (d * d) as u64
}

/// sfc32, as core's seededRandom: a–d are the seed's first 16 bytes as big-endian u32.
pub struct Sfc32 {
    a: u32,
    b: u32,
    c: u32,
    d: u32,
}

impl Sfc32 {
    pub fn new(seed: &[u8; 32]) -> Self {
        let word = |i: usize| u32::from_be_bytes([seed[i], seed[i + 1], seed[i + 2], seed[i + 3]]);
        Self { a: word(0), b: word(4), c: word(8), d: word(12) }
    }

    pub fn next_u32(&mut self) -> u32 {
        let t = self.a.wrapping_add(self.b).wrapping_add(self.d);
        self.d = self.d.wrapping_add(1);
        self.a = self.b ^ (self.b >> 9);
        self.b = self.c.wrapping_add(self.c << 3);
        self.c = (self.c << 21) | (self.c >> 11);
        self.c = self.c.wrapping_add(t);
        t
    }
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
    let n = ps.len().min(MAX_TOKENS);
    let mut rng = Sfc32::new(seed);
    let mut perm = [0u16; MAX_TOKENS];
    let mut counts = Counts::default();
    for total in totals.iter_mut() {
        perm[..n].copy_from_slice(&ps[..n]);
        let mut i = n;
        while i > 1 {
            i -= 1;
            let j = ((rng.next_u32() as u64 * (i as u64 + 1)) >> 32) as usize;
            perm.swap(i, j);
        }
        let mut hour = 0u64;
        for k in 0..n {
            hour += squared_error(perm[k], ups[k]);
        }
        if hour > brier_hour {
            counts.worse_hour += 1;
        } else if hour == brier_hour {
            counts.tied_hour += 1;
        }
        *total += hour;
        if *total > new_sum {
            counts.worse += 1;
        } else if *total == new_sum {
            counts.tied += 1;
        }
    }
    counts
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
        // -0.0 equals 0.0 but hashes differently: it would hand the poster a second seed.
        let mut negative_zero = ENTRY1;
        negative_zero[2] = -0.0;
        assert!(up_mask(5, &negative_zero, &EXIT1, &cost1(), 0b00100).is_err());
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
