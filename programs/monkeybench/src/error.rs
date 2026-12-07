use anchor_lang::prelude::*;

#[error_code]
pub enum MonkeybenchError {
    #[msg("Hours start on a full UTC hour")]
    NotOnTheHour,
    #[msg("That hour has already started")]
    TooLate,
    #[msg("The hour is before the period's first hour")]
    BeforePeriodStart,
    #[msg("An hour can be settled only after its exit candle closes")]
    TooEarlyToSettle,
    #[msg("A name is 1 to 32 bytes of printable ASCII")]
    BadName,
    #[msg("This signer is not allowed to do that")]
    Unauthorized,
    #[msg("A round has 1 to 10 tokens, one pool and one cost in [0, 1) each")]
    BadUniverse,
    #[msg("A live token needs finite prices above 0; a void token has none")]
    BadPrice,
    #[msg("The reveal window for this hour has closed")]
    RevealClosed,
    #[msg("The reveal window for this hour is still open")]
    TooEarlyToForfeit,
    #[msg("These calls and salt do not match the seal")]
    CommitmentMismatch,
    #[msg("One call per token of the round")]
    WrongCallCount,
    #[msg("A probability is 0 to 10000 basis points")]
    BadProbability,
    #[msg("The house seal is a research record, not an arena entry")]
    HouseSeal,
}
