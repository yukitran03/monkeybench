use std::path::Path;

use litesvm::{types::TransactionResult, LiteSVM};
use sha2::{Digest, Sha256};
use solana_address::{address, Address};
use solana_clock::Clock;
use solana_instruction::{AccountMeta, Instruction};
use solana_keypair::Keypair;
use solana_signer::Signer;
use solana_transaction::Transaction;

const PROGRAM_ID: Address = address!("3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La");
// ADMIN under --features local-test. Sigverify is off, so admin transactions need no key.
const ADMIN: Address = address!("GmaDrppBC7P5ARKV8g3djiwP89vz1jLK23V2GBjuAEGB");
const SYSTEM_PROGRAM: Address = address!("11111111111111111111111111111111");

/// The next hour; tests start half an hour before it.
const H: i64 = 1_796_623_200;
const NOW: i64 = H - 1800;

struct Fixture {
    svm: LiteSVM,
    team: Keypair,
    other: Keypair,
}

fn program_binary() -> &'static str {
    concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/deploy/monkeybench.so")
}

fn fixture() -> Fixture {
    assert!(
        Path::new(program_binary()).exists(),
        "build the local-test program first: anchor build --ignore-keys -- --features local-test"
    );
    let mut svm = LiteSVM::new().with_sigverify(false);
    svm.add_program_from_file(PROGRAM_ID, program_binary()).unwrap();
    let team = Keypair::new();
    let other = Keypair::new();
    svm.airdrop(&ADMIN, 10_000_000_000).unwrap();
    svm.airdrop(&team.pubkey(), 10_000_000_000).unwrap();
    svm.airdrop(&other.pubkey(), 10_000_000_000).unwrap();
    let mut fixture = Fixture { svm, team, other };
    set_time(&mut fixture, NOW);
    fixture
}

fn set_time(fixture: &mut Fixture, unix_timestamp: i64) {
    let mut clock = fixture.svm.get_sysvar::<Clock>();
    clock.unix_timestamp = unix_timestamp;
    fixture.svm.set_sysvar(&clock);
}

fn discriminator(name: &str) -> Vec<u8> {
    Sha256::digest(format!("global:{name}")).as_slice()[..8].to_vec()
}

fn account_discriminator(name: &str) -> Vec<u8> {
    Sha256::digest(format!("account:{name}")).as_slice()[..8].to_vec()
}

fn hash(label: &str) -> [u8; 32] {
    Sha256::digest(label.as_bytes()).into()
}

fn pda<const N: usize>(seeds: &[&[u8]; N]) -> Address {
    Address::derive_program_address(seeds, &PROGRAM_ID).expect("valid PDA").0
}

fn period_address(config_hash: &[u8; 32], start_t: i64) -> Address {
    pda(&[b"period", config_hash, &start_t.to_le_bytes()])
}

fn entrant_address(authority: &Address) -> Address {
    pda(&[b"entrant", authority.as_ref()])
}

fn seal_address(entrant: &Address, t: i64) -> Address {
    pda(&[b"seal", entrant.as_ref(), &t.to_le_bytes()])
}

fn settlement_address(t: i64) -> Address {
    pda(&[b"settle", &t.to_le_bytes()])
}

fn open_period_ix(config: &str, start_t: i64, official: bool, admin: Address) -> Instruction {
    let config_hash = hash(config);
    let mut data = discriminator("open_period");
    data.extend_from_slice(&config_hash);
    data.extend_from_slice(&hash("prereg"));
    data.extend_from_slice(&start_t.to_le_bytes());
    data.push(official as u8);
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(period_address(&config_hash, start_t), false),
            AccountMeta::new(admin, true),
            AccountMeta::new_readonly(SYSTEM_PROGRAM, false),
        ],
        data,
    }
}

fn register_entrant_ix(authority: Address, name: &[u8]) -> Instruction {
    let mut data = discriminator("register_entrant");
    data.extend_from_slice(&(name.len() as u32).to_le_bytes());
    data.extend_from_slice(name);
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(entrant_address(&authority), false),
            AccountMeta::new(authority, true),
            AccountMeta::new_readonly(SYSTEM_PROGRAM, false),
        ],
        data,
    }
}

fn seal_ix(entrant_of: Address, signer: Address, period: Address, t: i64, label: &str) -> Instruction {
    let entrant = entrant_address(&entrant_of);
    let mut data = discriminator("seal");
    data.extend_from_slice(&t.to_le_bytes());
    data.extend_from_slice(&hash(label));
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(seal_address(&entrant, t), false),
            AccountMeta::new(entrant, false),
            AccountMeta::new_readonly(period, false),
            AccountMeta::new(signer, true),
            AccountMeta::new_readonly(SYSTEM_PROGRAM, false),
        ],
        data,
    }
}

fn settle_ix(t: i64, label: &str, signer: Address) -> Instruction {
    let house = entrant_address(&ADMIN);
    let mut data = discriminator("settle");
    data.extend_from_slice(&t.to_le_bytes());
    data.extend_from_slice(&hash(label));
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(settlement_address(t), false),
            AccountMeta::new_readonly(house, false),
            AccountMeta::new_readonly(seal_address(&house, t), false),
            AccountMeta::new(signer, true),
            AccountMeta::new_readonly(SYSTEM_PROGRAM, false),
        ],
        data,
    }
}

fn send(fixture: &mut Fixture, instruction: Instruction, payer: Address, signers: &[&Keypair]) -> TransactionResult {
    // A fresh blockhash each time, so a repeated instruction is a new transaction.
    fixture.svm.expire_blockhash();
    let mut transaction = Transaction::new_with_payer(&[instruction], Some(&payer));
    transaction.message.recent_blockhash = fixture.svm.latest_blockhash();
    if !signers.is_empty() {
        transaction.partial_sign(signers, fixture.svm.latest_blockhash());
    }
    fixture.svm.send_transaction(transaction)
}

fn as_admin(fixture: &mut Fixture, instruction: Instruction) -> TransactionResult {
    send(fixture, instruction, ADMIN, &[])
}

fn as_team(fixture: &mut Fixture, instruction: Instruction) -> TransactionResult {
    let team = fixture.team.insecure_clone();
    send(fixture, instruction, team.pubkey(), &[&team])
}

fn as_other(fixture: &mut Fixture, instruction: Instruction) -> TransactionResult {
    let other = fixture.other.insecure_clone();
    send(fixture, instruction, other.pubkey(), &[&other])
}

fn assert_error(result: TransactionResult, expected: &str) {
    let failure = result.expect_err("instruction should fail");
    assert!(
        failure.meta.logs.iter().any(|line| line.contains(expected)),
        "expected {expected} in logs: {:?}",
        failure.meta.logs
    );
}

fn data(fixture: &Fixture, account: &Address, name: &str) -> Vec<u8> {
    let account = fixture.svm.get_account(account).expect("account exists");
    assert_eq!(account.owner, PROGRAM_ID);
    assert_eq!(account.data[..8], account_discriminator(name)[..]);
    account.data
}

fn i64_at(data: &[u8], at: usize) -> i64 {
    i64::from_le_bytes(data[at..at + 8].try_into().unwrap())
}

/// Opens the period "cfg" starting at H, registers the team (and the house) and returns the period.
fn ready(fixture: &mut Fixture) -> Address {
    as_admin(fixture, open_period_ix("cfg", H, true, ADMIN)).unwrap();
    as_admin(fixture, register_entrant_ix(ADMIN, b"monkeybench-house")).unwrap();
    let team = fixture.team.pubkey();
    as_team(fixture, register_entrant_ix(team, b"team")).unwrap();
    period_address(&hash("cfg"), H)
}

#[test]
fn open_period_by_admin_before_start() {
    let mut fixture = fixture();
    as_admin(&mut fixture, open_period_ix("cfg", H, true, ADMIN)).unwrap();
    let period = data(&fixture, &period_address(&hash("cfg"), H), "Period");
    assert_eq!(period[8..40], hash("cfg"));
    assert_eq!(period[40..72], hash("prereg"));
    assert_eq!(i64_at(&period, 72), H);
    assert_eq!(period[80], 1);
    assert_eq!(i64_at(&period, 81), NOW);
    let slot = fixture.svm.get_sysvar::<Clock>().slot;
    assert_eq!(u64::from_le_bytes(period[89..97].try_into().unwrap()), slot);
}

#[test]
fn open_period_rejects_non_admin() {
    let mut fixture = fixture();
    let other = fixture.other.pubkey();
    assert_error(as_other(&mut fixture, open_period_ix("cfg", H, true, other)), "Unauthorized");
}

#[test]
fn open_period_rejects_past_start() {
    let mut fixture = fixture();
    assert_error(as_admin(&mut fixture, open_period_ix("cfg", H - 3600, false, ADMIN)), "TooLate");
}

#[test]
fn open_period_rejects_off_hour_start() {
    let mut fixture = fixture();
    assert_error(as_admin(&mut fixture, open_period_ix("cfg", H + 60, false, ADMIN)), "NotOnTheHour");
}

#[test]
fn register_entrant_stores_padded_name() {
    let mut fixture = fixture();
    let team = fixture.team.pubkey();
    as_team(&mut fixture, register_entrant_ix(team, b"team")).unwrap();
    let entrant = data(&fixture, &entrant_address(&team), "Entrant");
    assert_eq!(entrant[8..40], team.to_bytes());
    let mut name = [0u8; 32];
    name[..4].copy_from_slice(b"team");
    assert_eq!(entrant[40..72], name);
    assert_eq!(i64_at(&entrant, 72), NOW);
    assert_eq!(u32::from_le_bytes(entrant[80..84].try_into().unwrap()), 0);
}

#[test]
fn register_entrant_rejects_bad_name() {
    let mut fixture = fixture();
    let team = fixture.team.pubkey();
    for name in [&b""[..], &[b'a'; 33][..], "héllo".as_bytes()] {
        assert_error(as_team(&mut fixture, register_entrant_ix(team, name)), "BadName");
    }
}

#[test]
fn seal_before_t_stores_fields() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    let team = fixture.team.pubkey();
    as_team(&mut fixture, seal_ix(team, team, period, H, "calls")).unwrap();
    let entrant = entrant_address(&team);
    let seal = data(&fixture, &seal_address(&entrant, H), "Seal");
    assert_eq!(seal[8..40], entrant.to_bytes());
    assert_eq!(seal[40..72], period.to_bytes());
    assert_eq!(i64_at(&seal, 72), H);
    assert_eq!(seal[80..112], hash("calls"));
    assert_eq!(i64_at(&seal, 112), NOW);
    let after = data(&fixture, &entrant, "Entrant");
    assert_eq!(u32::from_le_bytes(after[80..84].try_into().unwrap()), 1);
}

#[test]
fn seal_rejects_at_or_after_t() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    let team = fixture.team.pubkey();
    set_time(&mut fixture, H);
    assert_error(as_team(&mut fixture, seal_ix(team, team, period, H, "calls")), "TooLate");
    set_time(&mut fixture, H + 1);
    assert_error(as_team(&mut fixture, seal_ix(team, team, period, H, "calls")), "TooLate");
}

#[test]
fn seal_twice_same_hour_rejected_even_with_other_period() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    as_admin(&mut fixture, open_period_ix("other-cfg", H, false, ADMIN)).unwrap();
    let other_period = period_address(&hash("other-cfg"), H);
    let team = fixture.team.pubkey();
    as_team(&mut fixture, seal_ix(team, team, period, H, "first")).unwrap();
    assert_error(as_team(&mut fixture, seal_ix(team, team, period, H, "second")), "already in use");
    assert_error(as_team(&mut fixture, seal_ix(team, team, other_period, H, "third")), "already in use");
    let seal = data(&fixture, &seal_address(&entrant_address(&team), H), "Seal");
    assert_eq!(seal[80..112], hash("first"));
}

#[test]
fn seal_rejects_other_signer() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    let team = fixture.team.pubkey();
    let other = fixture.other.pubkey();
    assert_error(as_other(&mut fixture, seal_ix(team, other, period, H, "forged")), "Unauthorized");
}

#[test]
fn seal_rejects_off_hour_and_before_period_start() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    let team = fixture.team.pubkey();
    assert_error(as_team(&mut fixture, seal_ix(team, team, period, H + 1800, "calls")), "NotOnTheHour");
    as_admin(&mut fixture, open_period_ix("later", H + 3600, false, ADMIN)).unwrap();
    let later = period_address(&hash("later"), H + 3600);
    assert_error(as_team(&mut fixture, seal_ix(team, team, later, H, "calls")), "BeforePeriodStart");
}

#[test]
fn settle_after_exit_by_admin() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    as_admin(&mut fixture, seal_ix(ADMIN, ADMIN, period, H, "batch")).unwrap();
    set_time(&mut fixture, H + 3660);
    as_admin(&mut fixture, settle_ix(H, "outcomes", ADMIN)).unwrap();
    let settlement = data(&fixture, &settlement_address(H), "Settlement");
    assert_eq!(settlement[8..40], period.to_bytes());
    assert_eq!(i64_at(&settlement, 40), H);
    assert_eq!(settlement[48..80], hash("outcomes"));
    assert_eq!(i64_at(&settlement, 80), H + 3660);
}

#[test]
fn settle_rejects_too_early() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    as_admin(&mut fixture, seal_ix(ADMIN, ADMIN, period, H, "batch")).unwrap();
    set_time(&mut fixture, H + 3659);
    assert_error(as_admin(&mut fixture, settle_ix(H, "outcomes", ADMIN)), "TooEarlyToSettle");
}

#[test]
fn settle_rejects_without_house_seal() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    let team = fixture.team.pubkey();
    as_team(&mut fixture, seal_ix(team, team, period, H, "calls")).unwrap();
    set_time(&mut fixture, H + 3660);
    assert_error(as_admin(&mut fixture, settle_ix(H, "outcomes", ADMIN)), "AccountNotInitialized");
}

#[test]
fn settle_rejects_second_settle() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    as_admin(&mut fixture, seal_ix(ADMIN, ADMIN, period, H, "batch")).unwrap();
    set_time(&mut fixture, H + 3660);
    as_admin(&mut fixture, settle_ix(H, "outcomes", ADMIN)).unwrap();
    assert_error(as_admin(&mut fixture, settle_ix(H, "other outcomes", ADMIN)), "already in use");
}

#[test]
fn settle_rejects_non_admin() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    as_admin(&mut fixture, seal_ix(ADMIN, ADMIN, period, H, "batch")).unwrap();
    set_time(&mut fixture, H + 3660);
    let other = fixture.other.pubkey();
    assert_error(as_other(&mut fixture, settle_ix(H, "outcomes", other)), "Unauthorized");
}

// ---------------------------------------------------------------------------------------------
// Arena: rounds, outcomes, scorecards, reveal, forfeit. The numbers come from
// packages/chain/test/arena-vector.json, which the TypeScript scorer reproduces.

const COMPUTE_BUDGET: Address = address!("ComputeBudget111111111111111111111111111111");
const WINDOW: i64 = 86_400;
const SALT: [u8; 32] = [7; 32];

fn round_address(t: i64) -> Address {
    pda(&[b"round", &t.to_le_bytes()])
}

fn outcomes_address(t: i64) -> Address {
    pda(&[b"outcomes", &t.to_le_bytes()])
}

fn entry_address(seal: &Address) -> Address {
    pda(&[b"entry", seal.as_ref()])
}

fn scorecard_address(period: &Address, entrant: &Address) -> Address {
    pda(&[b"scorecard", period.as_ref(), entrant.as_ref()])
}

fn vec_len(data: &mut Vec<u8>, n: usize) {
    data.extend_from_slice(&(n as u32).to_le_bytes());
}

fn token(i: u8) -> Address {
    Address::new_from_array([i + 1; 32])
}

fn open_round_ix(t: i64, cost: &[f64], signer: Address) -> Instruction {
    open_round_raw_ix(t, cost.len(), cost.len(), cost, signer)
}

fn open_round_raw_ix(t: i64, tokens: usize, pools: usize, cost: &[f64], signer: Address) -> Instruction {
    let mut data = discriminator("open_round");
    data.extend_from_slice(&t.to_le_bytes());
    vec_len(&mut data, tokens);
    for i in 0..tokens {
        data.extend_from_slice(token(i as u8).as_ref());
    }
    vec_len(&mut data, pools);
    for i in 0..pools {
        data.extend_from_slice(token(100 + i as u8).as_ref());
    }
    vec_len(&mut data, cost.len());
    for c in cost {
        data.extend_from_slice(&c.to_le_bytes());
    }
    data.extend_from_slice(&hash("universe"));
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(round_address(t), false),
            AccountMeta::new(signer, true),
            AccountMeta::new_readonly(SYSTEM_PROGRAM, false),
        ],
        data,
    }
}

fn post_outcomes_ix(t: i64, entry: &[f64], exit: &[f64], void_mask: u16, signer: Address) -> Instruction {
    let mut data = discriminator("post_outcomes");
    data.extend_from_slice(&t.to_le_bytes());
    vec_len(&mut data, entry.len());
    for x in entry {
        data.extend_from_slice(&x.to_le_bytes());
    }
    vec_len(&mut data, exit.len());
    for x in exit {
        data.extend_from_slice(&x.to_le_bytes());
    }
    data.extend_from_slice(&void_mask.to_le_bytes());
    data.extend_from_slice(&hash("candles"));
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(outcomes_address(t), false),
            AccountMeta::new_readonly(round_address(t), false),
            AccountMeta::new(signer, true),
            AccountMeta::new_readonly(SYSTEM_PROGRAM, false),
        ],
        data,
    }
}

fn open_scorecard_ix(period: Address, authority: Address, payer: Address) -> Instruction {
    let entrant = entrant_address(&authority);
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(scorecard_address(&period, &entrant), false),
            AccountMeta::new_readonly(period, false),
            AccountMeta::new_readonly(entrant, false),
            AccountMeta::new(payer, true),
            AccountMeta::new_readonly(SYSTEM_PROGRAM, false),
        ],
        data: discriminator("open_scorecard"),
    }
}

/// The accounts reveal and forfeit share, for `authority`'s seal of hour `t` under `period`.
fn entry_accounts(authority: Address, period: Address, t: i64, payer: Address) -> Vec<AccountMeta> {
    let entrant = entrant_address(&authority);
    let seal = seal_address(&entrant, t);
    vec![
        AccountMeta::new(entry_address(&seal), false),
        AccountMeta::new_readonly(seal, false),
        AccountMeta::new_readonly(entrant, false),
        AccountMeta::new_readonly(outcomes_address(t), false),
        AccountMeta::new(scorecard_address(&period, &entrant), false),
        AccountMeta::new(payer, true),
        AccountMeta::new_readonly(SYSTEM_PROGRAM, false),
    ]
}

fn reveal_ix(authority: Address, period: Address, t: i64, ps: &[u16], salt: [u8; 32], payer: Address) -> Instruction {
    let mut data = discriminator("reveal");
    vec_len(&mut data, ps.len());
    for p in ps {
        data.extend_from_slice(&p.to_le_bytes());
    }
    data.extend_from_slice(&salt);
    Instruction { program_id: PROGRAM_ID, accounts: entry_accounts(authority, period, t, payer), data }
}

fn forfeit_ix(authority: Address, period: Address, t: i64, payer: Address) -> Instruction {
    Instruction {
        program_id: PROGRAM_ID,
        accounts: entry_accounts(authority, period, t, payer),
        data: discriminator("forfeit"),
    }
}

fn compute_limit_ix(units: u32) -> Instruction {
    let mut data = vec![2u8];
    data.extend_from_slice(&units.to_le_bytes());
    Instruction { program_id: COMPUTE_BUDGET, accounts: vec![], data }
}

/// sha256("mb1:entry:v1" ‖ t ‖ entrant ‖ n ‖ ps ‖ salt), written out independently of the program.
fn commitment_of(entrant: &Address, t: i64, ps: &[u16], salt: &[u8; 32]) -> [u8; 32] {
    let mut h = Sha256::new();
    h.update(b"mb1:entry:v1");
    h.update(t.to_le_bytes());
    h.update(entrant.as_ref());
    h.update([ps.len() as u8]);
    for p in ps {
        h.update(p.to_le_bytes());
    }
    h.update(salt);
    h.finalize().into()
}

fn seal_commit_ix(authority: Address, period: Address, t: i64, commitment: [u8; 32]) -> Instruction {
    let entrant = entrant_address(&authority);
    let mut data = discriminator("seal");
    data.extend_from_slice(&t.to_le_bytes());
    data.extend_from_slice(&commitment);
    Instruction {
        program_id: PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(seal_address(&entrant, t), false),
            AccountMeta::new(entrant, false),
            AccountMeta::new_readonly(period, false),
            AccountMeta::new(authority, true),
            AccountMeta::new_readonly(SYSTEM_PROGRAM, false),
        ],
        data,
    }
}

fn reveal_as(fixture: &mut Fixture, payer: &Keypair, instruction: Instruction) -> TransactionResult {
    fixture.svm.expire_blockhash();
    let mut transaction =
        Transaction::new_with_payer(&[compute_limit_ix(1_400_000), instruction], Some(&payer.pubkey()));
    transaction.partial_sign(&[payer], fixture.svm.latest_blockhash());
    fixture.svm.send_transaction(transaction)
}

fn u16_at(data: &[u8], at: usize) -> u16 {
    u16::from_le_bytes(data[at..at + 2].try_into().unwrap())
}

fn u32_at(data: &[u8], at: usize) -> u32 {
    u32::from_le_bytes(data[at..at + 4].try_into().unwrap())
}

fn u64_at(data: &[u8], at: usize) -> u64 {
    u64::from_le_bytes(data[at..at + 8].try_into().unwrap())
}

// The golden vector's two hours (H and H + 1h).
const PS1: [u16; 5] = [7000, 3000, 5000, 4000, 6500];
const ENTRY1: [f64; 5] = [1.0, 2.0, 0.0, 3.0, 2.0];
const EXIT1: [f64; 5] = [1.02, 1.99, 0.0, 3.3, 2.01];
const VOID1: u16 = 0b00100;
const PS2: [u16; 10] = [9000, 100, 5000, 7500, 2500, 6000, 4000, 8000, 3000, 5500];
const ENTRY2: [f64; 10] = [1.0, 1.1, 1.2, 1.3, 1.4, 0.0, 1.6, 1.7, 1.8, 1.9];
const EXIT2: [f64; 10] = [1.03, 1.133, 1.188, 1.287, 1.442, 0.0, 1.584, 1.751, 1.782, 1.957];
const VOID2: u16 = 0b0000100000;

fn cost1() -> [f64; 5] {
    [0.005, 0.005, 0.005, 0.2, 2.01 / 2.0 - 1.0]
}

/// ready() plus both golden rounds opened and the team's two hours sealed, at NOW.
fn arena_ready(fixture: &mut Fixture) -> Address {
    let period = ready(fixture);
    as_admin(fixture, open_round_ix(H, &cost1(), ADMIN)).unwrap();
    as_admin(fixture, open_round_ix(H + 3600, &[0.005; 10], ADMIN)).unwrap();
    let team = fixture.team.pubkey();
    let entrant = entrant_address(&team);
    as_team(fixture, seal_commit_ix(team, period, H, commitment_of(&entrant, H, &PS1, &SALT))).unwrap();
    as_team(fixture, seal_commit_ix(team, period, H + 3600, commitment_of(&entrant, H + 3600, &PS2, &SALT)))
        .unwrap();
    as_team(fixture, open_scorecard_ix(period, team, team)).unwrap();
    period
}

fn post_first(fixture: &mut Fixture) {
    set_time(fixture, H + 3660);
    as_admin(fixture, post_outcomes_ix(H, &ENTRY1, &EXIT1, VOID1, ADMIN)).unwrap();
}

fn post_second(fixture: &mut Fixture) {
    set_time(fixture, H + 7260);
    as_admin(fixture, post_outcomes_ix(H + 3600, &ENTRY2, &EXIT2, VOID2, ADMIN)).unwrap();
}

fn card(fixture: &Fixture, period: &Address, authority: &Address) -> Vec<u8> {
    let entrant = entrant_address(authority);
    data(fixture, &scorecard_address(period, &entrant), "Scorecard")
}

#[test]
fn open_round_stores_the_universe_and_pads_with_zeros() {
    let mut fixture = fixture();
    as_admin(&mut fixture, open_round_ix(H, &cost1(), ADMIN)).unwrap();
    let round = data(&fixture, &round_address(H), "Round");
    assert_eq!(i64_at(&round, 8), H);
    assert_eq!(round[16], 5);
    assert_eq!(round[17..49], token(0).as_ref()[..]);
    assert_eq!(round[17 + 4 * 32..17 + 5 * 32], token(4).as_ref()[..]);
    assert!(round[17 + 5 * 32..17 + 10 * 32].iter().all(|b| *b == 0));
    assert_eq!(round[337..369], token(100).as_ref()[..]);
    let cost_at = 17 + 640;
    assert_eq!(f64::from_le_bytes(round[cost_at + 32..cost_at + 40].try_into().unwrap()), 2.01 / 2.0 - 1.0);
    assert_eq!(round[cost_at + 80..cost_at + 112], hash("universe"));
    assert_eq!(i64_at(&round, cost_at + 112), NOW);
}

#[test]
fn open_round_rejects_non_admin_late_and_off_hour() {
    let mut fixture = fixture();
    let other = fixture.other.pubkey();
    assert_error(as_other(&mut fixture, open_round_ix(H, &cost1(), other)), "Unauthorized");
    assert_error(as_admin(&mut fixture, open_round_ix(H + 60, &cost1(), ADMIN)), "NotOnTheHour");
    assert_error(as_admin(&mut fixture, open_round_ix(H - 3600, &cost1(), ADMIN)), "TooLate");
    set_time(&mut fixture, H);
    assert_error(as_admin(&mut fixture, open_round_ix(H, &cost1(), ADMIN)), "TooLate");
}

#[test]
fn open_round_rejects_a_bad_universe() {
    let mut fixture = fixture();
    assert_error(as_admin(&mut fixture, open_round_ix(H, &[], ADMIN)), "BadUniverse");
    assert_error(as_admin(&mut fixture, open_round_ix(H, &[0.005; 11], ADMIN)), "BadUniverse");
    assert_error(as_admin(&mut fixture, open_round_raw_ix(H, 3, 2, &[0.005; 3], ADMIN)), "BadUniverse");
    assert_error(as_admin(&mut fixture, open_round_ix(H, &[0.005, -0.1], ADMIN)), "BadUniverse");
    assert_error(as_admin(&mut fixture, open_round_ix(H, &[0.005, 1.0], ADMIN)), "BadUniverse");
    assert_error(as_admin(&mut fixture, open_round_ix(H, &[0.005, f64::INFINITY], ADMIN)), "BadUniverse");
    // Borsh refuses NaN before the program sees it.
    assert!(as_admin(&mut fixture, open_round_ix(H, &[0.005, f64::NAN], ADMIN)).is_err());
}

#[test]
fn post_outcomes_computes_the_up_mask_from_prices() {
    let mut fixture = fixture();
    as_admin(&mut fixture, open_round_ix(H, &cost1(), ADMIN)).unwrap();
    set_time(&mut fixture, H + 3659);
    assert_error(as_admin(&mut fixture, post_outcomes_ix(H, &ENTRY1, &EXIT1, VOID1, ADMIN)), "TooEarlyToSettle");
    set_time(&mut fixture, H + 3660);
    let other = fixture.other.pubkey();
    assert_error(as_other(&mut fixture, post_outcomes_ix(H, &ENTRY1, &EXIT1, VOID1, other)), "Unauthorized");
    as_admin(&mut fixture, post_outcomes_ix(H, &ENTRY1, &EXIT1, VOID1, ADMIN)).unwrap();
    let outcomes = data(&fixture, &outcomes_address(H), "Outcomes");
    assert_eq!(i64_at(&outcomes, 8), H);
    assert_eq!(outcomes[16], 5);
    assert_eq!(f64::from_le_bytes(outcomes[17 + 80 + 8..17 + 80 + 16].try_into().unwrap()), 1.99);
    let masks = 17 + 160;
    assert_eq!(u16_at(&outcomes, masks), VOID1);
    assert_eq!(u16_at(&outcomes, masks + 2), 0b00001, "token 4 has ret == c, which is not up");
    assert_eq!(outcomes[masks + 4..masks + 36], hash("candles"));
    assert_eq!(i64_at(&outcomes, masks + 36), H + 3660);
    assert!(as_admin(&mut fixture, post_outcomes_ix(H, &ENTRY1, &EXIT1, VOID1, ADMIN)).is_err());
}

#[test]
fn post_outcomes_needs_a_round_and_sane_prices() {
    let mut fixture = fixture();
    set_time(&mut fixture, H + 3660);
    assert!(as_admin(&mut fixture, post_outcomes_ix(H, &ENTRY1, &EXIT1, VOID1, ADMIN)).is_err());
    set_time(&mut fixture, NOW);
    as_admin(&mut fixture, open_round_ix(H, &cost1(), ADMIN)).unwrap();
    set_time(&mut fixture, H + 3660);
    let mut priced_void = EXIT1;
    priced_void[2] = 1.0;
    assert_error(as_admin(&mut fixture, post_outcomes_ix(H, &ENTRY1, &priced_void, VOID1, ADMIN)), "BadPrice");
    let mut free = ENTRY1;
    free[0] = 0.0;
    assert_error(as_admin(&mut fixture, post_outcomes_ix(H, &free, &EXIT1, VOID1, ADMIN)), "BadPrice");
    let mut infinite = EXIT1;
    infinite[1] = f64::INFINITY;
    assert_error(as_admin(&mut fixture, post_outcomes_ix(H, &ENTRY1, &infinite, VOID1, ADMIN)), "BadPrice");
    assert_error(as_admin(&mut fixture, post_outcomes_ix(H, &ENTRY1, &EXIT1, VOID1 | 0b100000, ADMIN)), "BadPrice");
    let mut negative_zero = EXIT1;
    negative_zero[2] = -0.0;
    assert_error(as_admin(&mut fixture, post_outcomes_ix(H, &ENTRY1, &negative_zero, VOID1, ADMIN)), "BadPrice");
    assert_error(as_admin(&mut fixture, post_outcomes_ix(H, &ENTRY1[..4], &EXIT1[..4], VOID1, ADMIN)), "BadPrice");
}

#[test]
fn open_scorecard_refuses_the_house_and_a_second_time() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    assert_error(as_admin(&mut fixture, open_scorecard_ix(period, ADMIN, ADMIN)), "HouseSeal");
    let team = fixture.team.pubkey();
    as_team(&mut fixture, open_scorecard_ix(period, team, team)).unwrap();
    let card = card(&fixture, &period, &team);
    assert_eq!(card.len(), 8120);
    assert_eq!(card[8032..8064], entrant_address(&team).as_ref()[..]);
    assert_eq!(card[8064..8096], period.as_ref()[..]);
    assert!(as_team(&mut fixture, open_scorecard_ix(period, team, team)).is_err());
}

#[test]
fn reveal_scores_the_golden_hours() {
    let mut fixture = fixture();
    let period = arena_ready(&mut fixture);
    let team = fixture.team.insecure_clone();
    post_first(&mut fixture);
    reveal_as(&mut fixture, &team, reveal_ix(team.pubkey(), period, H, &PS1, SALT, team.pubkey())).unwrap();

    let seal = seal_address(&entrant_address(&team.pubkey()), H);
    let entry = data(&fixture, &entry_address(&seal), "Entry");
    assert_eq!(entry[8..40], seal.as_ref()[..]);
    assert_eq!(i64_at(&entry, 104), H);
    assert_eq!(entry[112], 5);
    assert_eq!(u16_at(&entry, 113), 7000);
    assert_eq!(entry[133], 0, "not forfeited");
    assert_eq!(entry[134], 4, "scored");
    assert_eq!(u32_at(&entry, 135), 76_250_000);
    assert_eq!(u16_at(&entry, 139), 740);
    assert_eq!(u16_at(&entry, 141), 260);

    let first = card(&fixture, &period, &team.pubkey());
    assert_eq!(u64_at(&first, 8), 76_250_000);
    assert_eq!(u64_at(&first, 16), 76_250_000);
    assert_eq!(u64_at(&first, 24), 86_250_000);
    assert_eq!(u64_at(&first, 8008), 76_250_000);
    assert_eq!(u32_at(&first, 8096), 1);
    assert_eq!(u32_at(&first, 8100), 4);
    assert_eq!(u16_at(&first, 8112), 740);
    assert_eq!(u16_at(&first, 8114), 260);

    post_second(&mut fixture);
    let result = reveal_as(&mut fixture, &team, reveal_ix(team.pubkey(), period, H + 3600, &PS2, SALT, team.pubkey()))
        .unwrap();
    println!("reveal of 10 tokens used {} CU", result.compute_units_consumed);
    assert!(result.compute_units_consumed < 1_200_000);

    let both = card(&fixture, &period, &team.pubkey());
    assert_eq!(u64_at(&both, 8008), 362_010_000);
    assert_eq!(u32_at(&both, 8100), 13);
    assert_eq!(u32_at(&both, 8096), 2);
    assert_eq!(u16_at(&both, 8112), 664);
    assert_eq!(u16_at(&both, 8114), 8);
    assert_eq!(u64_at(&both, 8), 284_010_000);
    assert_eq!(u64_at(&both, 16), 234_010_000);
    assert_eq!(u64_at(&both, 24), 422_010_000);
    assert_eq!(i64_at(&both, 8016), H);
    assert_eq!(i64_at(&both, 8024), H + 3600);
}

#[test]
fn out_of_order_reveals_keep_first_t_and_last_t() {
    let mut fixture = fixture();
    let period = arena_ready(&mut fixture);
    let team = fixture.team.insecure_clone();
    post_first(&mut fixture);
    post_second(&mut fixture);
    reveal_as(&mut fixture, &team, reveal_ix(team.pubkey(), period, H + 3600, &PS2, SALT, team.pubkey())).unwrap();
    reveal_as(&mut fixture, &team, reveal_ix(team.pubkey(), period, H, &PS1, SALT, team.pubkey())).unwrap();
    let both = card(&fixture, &period, &team.pubkey());
    assert_eq!(i64_at(&both, 8016), H);
    assert_eq!(i64_at(&both, 8024), H + 3600);
    assert_eq!(u64_at(&both, 8008), 362_010_000);
    assert_eq!(u16_at(&both, 8112), 664);
}

#[test]
fn reveal_rejects_wrong_salt_count_and_probability() {
    let mut fixture = fixture();
    let period = arena_ready(&mut fixture);
    let team = fixture.team.insecure_clone();
    post_first(&mut fixture);
    let me = team.pubkey();
    assert_error(reveal_as(&mut fixture, &team, reveal_ix(me, period, H, &PS1, [8; 32], me)), "CommitmentMismatch");
    assert_error(reveal_as(&mut fixture, &team, reveal_ix(me, period, H, &PS1[..4], SALT, me)), "WrongCallCount");
    let mut high = PS1;
    high[0] = 10_001;
    assert_error(reveal_as(&mut fixture, &team, reveal_ix(me, period, H, &high, SALT, me)), "BadProbability");
}

#[test]
fn reveal_needs_outcomes_closes_after_a_day_and_happens_once() {
    let mut fixture = fixture();
    let period = arena_ready(&mut fixture);
    let team = fixture.team.insecure_clone();
    let me = team.pubkey();
    set_time(&mut fixture, H + 3660);
    assert!(reveal_as(&mut fixture, &team, reveal_ix(me, period, H, &PS1, SALT, me)).is_err());
    as_admin(&mut fixture, post_outcomes_ix(H, &ENTRY1, &EXIT1, VOID1, ADMIN)).unwrap();
    set_time(&mut fixture, H + 3660 + WINDOW + 1);
    assert_error(reveal_as(&mut fixture, &team, reveal_ix(me, period, H, &PS1, SALT, me)), "RevealClosed");
    set_time(&mut fixture, H + 3660 + WINDOW);
    reveal_as(&mut fixture, &team, reveal_ix(me, period, H, &PS1, SALT, me)).unwrap();
    assert!(reveal_as(&mut fixture, &team, reveal_ix(me, period, H, &PS1, SALT, me)).is_err());
}

#[test]
fn anyone_may_reveal_and_the_team_is_credited() {
    let mut fixture = fixture();
    let period = arena_ready(&mut fixture);
    let stranger = fixture.other.insecure_clone();
    post_first(&mut fixture);
    let team = fixture.team.pubkey();
    reveal_as(&mut fixture, &stranger, reveal_ix(team, period, H, &PS1, SALT, stranger.pubkey())).unwrap();
    assert_eq!(u64_at(&card(&fixture, &period, &team), 8008), 76_250_000);
}

#[test]
fn reveal_credits_the_seals_period() {
    let mut fixture = fixture();
    let old = ready(&mut fixture);
    as_admin(&mut fixture, open_period_ix("cfg2", H + 3600, false, ADMIN)).unwrap();
    let new = period_address(&hash("cfg2"), H + 3600);
    as_admin(&mut fixture, open_round_ix(H + 3600, &[0.005; 10], ADMIN)).unwrap();
    let team = fixture.team.insecure_clone();
    let me = team.pubkey();
    let commitment = commitment_of(&entrant_address(&me), H + 3600, &PS2, &SALT);
    as_team(&mut fixture, seal_commit_ix(me, old, H + 3600, commitment)).unwrap();
    as_team(&mut fixture, open_scorecard_ix(old, me, me)).unwrap();
    as_team(&mut fixture, open_scorecard_ix(new, me, me)).unwrap();
    post_second(&mut fixture);
    // The scorecard named must be the seal's period; the newer one is refused.
    assert!(reveal_as(&mut fixture, &team, reveal_ix(me, new, H + 3600, &PS2, SALT, me)).is_err());
    reveal_as(&mut fixture, &team, reveal_ix(me, old, H + 3600, &PS2, SALT, me)).unwrap();
    assert_eq!(u32_at(&card(&fixture, &old, &me), 8096), 1);
    assert_eq!(u32_at(&card(&fixture, &new, &me), 8096), 0);
}

#[test]
fn the_house_seal_cannot_be_revealed_or_forfeited() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    as_admin(&mut fixture, open_round_ix(H, &cost1(), ADMIN)).unwrap();
    as_admin(&mut fixture, seal_ix(ADMIN, ADMIN, period, H, "batch")).unwrap();
    post_first(&mut fixture);
    let other = fixture.other.insecure_clone();
    assert!(reveal_as(&mut fixture, &other, reveal_ix(ADMIN, period, H, &PS1, SALT, other.pubkey())).is_err());
    set_time(&mut fixture, H + 3660 + WINDOW + 1);
    assert!(as_other(&mut fixture, forfeit_ix(ADMIN, period, H, other.pubkey())).is_err());
}

#[test]
fn forfeit_waits_for_the_window_and_counts_missed_calls() {
    let mut fixture = fixture();
    let period = arena_ready(&mut fixture);
    post_first(&mut fixture);
    let team = fixture.team.pubkey();
    let other = fixture.other.pubkey();
    set_time(&mut fixture, H + 3660 + WINDOW);
    assert_error(as_other(&mut fixture, forfeit_ix(team, period, H, other)), "TooEarlyToForfeit");
    set_time(&mut fixture, H + 3660 + WINDOW + 1);
    as_other(&mut fixture, forfeit_ix(team, period, H, other)).unwrap();
    let card = card(&fixture, &period, &team);
    assert_eq!(u32_at(&card, 8104), 1, "missed hours");
    assert_eq!(u32_at(&card, 8108), 4, "missed calls: the non-void tokens");
    assert_eq!(u32_at(&card, 8096), 0, "no scored hours");
    let seal = seal_address(&entrant_address(&team), H);
    let entry = data(&fixture, &entry_address(&seal), "Entry");
    assert_eq!(entry[133], 1, "forfeited");
    let team_key = fixture.team.insecure_clone();
    assert!(reveal_as(&mut fixture, &team_key, reveal_ix(team, period, H, &PS1, SALT, team)).is_err());
}

#[test]
fn forfeit_after_a_reveal_fails() {
    let mut fixture = fixture();
    let period = arena_ready(&mut fixture);
    let team = fixture.team.insecure_clone();
    post_first(&mut fixture);
    reveal_as(&mut fixture, &team, reveal_ix(team.pubkey(), period, H, &PS1, SALT, team.pubkey())).unwrap();
    set_time(&mut fixture, H + 3660 + WINDOW + 1);
    let other = fixture.other.pubkey();
    assert!(as_other(&mut fixture, forfeit_ix(team.pubkey(), period, H, other)).is_err());
}

#[test]
fn reveal_of_ten_scored_tokens_fits_the_compute_budget() {
    let mut fixture = fixture();
    let period = ready(&mut fixture);
    as_admin(&mut fixture, open_round_ix(H, &[0.005; 10], ADMIN)).unwrap();
    let team = fixture.team.insecure_clone();
    let me = team.pubkey();
    let ps: [u16; 10] = [9000, 100, 5000, 7500, 2500, 6000, 4000, 8000, 3000, 5500];
    as_team(&mut fixture, seal_commit_ix(me, period, H, commitment_of(&entrant_address(&me), H, &ps, &SALT))).unwrap();
    as_team(&mut fixture, open_scorecard_ix(period, me, me)).unwrap();
    let entry: [f64; 10] = [1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9];
    let exit: [f64; 10] = [1.03, 1.133, 1.188, 1.287, 1.442, 1.485, 1.584, 1.751, 1.782, 1.957];
    set_time(&mut fixture, H + 3660);
    as_admin(&mut fixture, post_outcomes_ix(H, &entry, &exit, 0, ADMIN)).unwrap();
    let result = reveal_as(&mut fixture, &team, reveal_ix(me, period, H, &ps, SALT, me)).unwrap();
    println!("reveal of 10 scored tokens used {} CU", result.compute_units_consumed);
    assert!(result.compute_units_consumed < 1_200_000);
    let card = card(&fixture, &period, &me);
    assert_eq!(u32_at(&card, 8100), 10);
}
