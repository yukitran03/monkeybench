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
