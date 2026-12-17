import { TablebaseLine } from './TablebaseLine'
import { exactTablebaseMove } from '../engine/tablebase'
import type { Chess } from 'chess.js'
import type { ReactNode, RefObject, SetStateAction, Dispatch, SyntheticEvent } from 'react'
import { formatWhitePovEvaluation, pvLineMoves, pvToSan, type EvalSnapshot, type PvMove } from '../engine/analysis'
import {
  OPENING_RATING_PRESETS,
  OPENING_SOURCES,
  OPENING_SPEEDS,
  type AnalysisExperience,
  type AnalyzePresetId,
  type OpeningRatingPresetId,
} from '../engine/appSettings'
import { cloudLineToSideToMoveScore, type CloudEvalResult } from '../engine/cloudEval'
import { selectCoachLineSource, type CoachDepthReading, type CoachSource } from '../engine/coach'
import { evaluationSourceLabel } from '../engine/evaluationSource'
import type { GameEnd } from '../engine/gameEnd'
import { bestMoveLabel, ponderMoveLabel } from '../engine/moveLabels'
import {
  openingMoveActionLabel,
  openingMoveGameCount,
  type OpeningDatabaseSource,
  type OpeningExplorerMove,
  type OpeningSpeed,
} from '../engine/openingExplorer'
import type { OpeningInfo } from '../engine/openingTable'
import { formatCloudNodes, percentage } from '../engine/panelReadings'
import { tablebaseMoveActionLabel, tablebaseMoveSummary, tablebaseSummary } from '../engine/tablebaseLabels'
import type { CloudEvalStatus } from '../hooks/useCloudEvaluation'
import type { GameNode, GameTreeHandle } from '../hooks/useGameTree'
import type { LichessLoginState } from '../hooks/useLichessLogin'
import type { OpeningExplorerState } from '../hooks/useOpeningExplorer'
import type { EngineLine } from '../hooks/useStockfishEngine'
import type { useTablebase } from '../hooks/useTablebase'
import { AnalysisGuide } from './AnalysisGuide'
import { HorizontalWdlBar } from './HorizontalWdlBar'
import { IconAlert, IconBarChart, IconDownload, IconKing, IconPlay, IconSearch, IconStop, IconSwords, IconZap } from './icons'
import { MoveListTree } from './MoveListTree'

const LICHESS_TOKEN_PAGE_URL = 'https://lichess.org/account/oauth/token/create?'

const analyzePresets: Array<{ id: AnalyzePresetId; label: string; summary: string }> = [
  { id: 'blunder-check', label: 'Fast Blunder Check', summary: 'Quick scan after each move.' },
  { id: 'game-review', label: 'Game Review', summary: 'Balanced depth across the line.' },
  { id: 'deep-candidate', label: 'Deep Candidate Search', summary: 'Higher depth and wider MultiPV.' },
  { id: 'mate-hunt', label: 'Mate Hunt', summary: 'Prioritize forced mating lines.' },
]

export type AnalyzeTabProps = {
  /** The position on the board, and how the panel is laid out. */
  fen: string
  orientation: 'white' | 'black'
  isMobileLayout: boolean
  showWdl: boolean
  analysisExperience: AnalysisExperience
  gameTree: GameTreeHandle
  mainLineNodes: GameNode[]
  isPositionStudy: boolean
  boardEnding: GameEnd | null
  navigateMoveListAndPonder: (chess: Chess) => void

  /** The engine and its search. */
  activePreset: AnalyzePresetId | null
  applyPreset: (presetId: AnalyzePresetId) => void
  runAnalyze: (candidateMoves?: string[]) => void
  analyzeCandidateMoves: (moves: string[]) => void
  stop: () => void
  activeGoCommand: string
  queueLength: number
  searchToStop: boolean
  analyzeIsPrimary: boolean
  currentFenLines: EngineLine[]
  candidateSearchMoves: string[]
  isCandidateSearch: boolean
  currentLastBestMove: string | null
  currentLastPonderMove: string | null
  currentEngineBestUci: string | null
  playPvLine: (lineFen: string, pv: string[], throughIndex: number) => void
  showLinePreview: (step: PvMove, steps: readonly PvMove[]) => void
  clearLinePreview: () => void

  /**
   * The coach's reading of the position. Most of it is derived for this tab
   * alone, and could be worked out here once its inputs are in a store.
   */
  coachLine: EngineLine
  positionSource: EngineLine | EvalSnapshot | null
  positionEngineChanged: boolean
  coachEvaluation: string
  coachVerdict: string | null
  coachBestMove: string | null
  coachBestMoveIsTablebase: boolean
  coachBestMoveText: string
  coachReplyMove: string | null
  coachReplyMoveText: string
  coachSource: CoachSource | null
  coachDepthReading: CoachDepthReading
  coachLineSan: string
  coachMoveInsight: { tags: string[]; summary: string; gapLabel: string | null } | null
  engineBookAgreement: boolean | null
  drillAwaitingAnswer: boolean

  /** What the opponent threatens. */
  requestThreat: () => void
  activeThreat: { boardFen: string; uci: string; san: string; evaluation: string } | null
  isProbingThreat: boolean
  threatError: string | null

  /** The review, offered here until it has run. */
  reviewOffered: boolean
  reviewFinishedGame: () => void

  /** The endgame tablebase and the cloud evaluation. */
  tablebase: ReturnType<typeof useTablebase>
  tablebaseStatusRef: RefObject<HTMLParagraphElement | null>
  currentCloudEval: CloudEvalResult | null
  cloudEvalStatus: CloudEvalStatus
  cloudEvalError: string | null
  cloudEvalMultiPv: number
  retryCloudEvaluation: () => void
  cloudEvalStatusRef: RefObject<HTMLParagraphElement | null>

  /** The opening explorer, and the Lichess login it can use. */
  opening: OpeningInfo | undefined
  openingExplorer: OpeningExplorerState
  openingExplorerStatusRef: RefObject<HTMLParagraphElement | null>
  openingIntelRef: RefObject<HTMLDivElement | null>
  openingSource: OpeningDatabaseSource
  setOpeningSource: Dispatch<SetStateAction<OpeningDatabaseSource>>
  openingSpeeds: OpeningSpeed[]
  toggleOpeningSpeed: (speed: OpeningSpeed) => void
  openingRatingPreset: OpeningRatingPresetId
  setOpeningRatingPreset: Dispatch<SetStateAction<OpeningRatingPresetId>>
  openingAuthToken: string
  setOpeningAuthToken: Dispatch<SetStateAction<string>>
  openingTotals: { white: number; draws: number; black: number } | null
  openingTotalGames: number
  openingTopMoves: OpeningExplorerMove[]
  analyzeTopBookMoves: () => void
  lichessOAuthToken: string | null
  lichessLogin: LichessLoginState
  startLichessLogin: () => void
  cancelLichessLogin: () => void
  logOutOfLichess: () => void

  /** Rows App.tsx builds once and shows in other panels too. */
  experienceToggle: ReactNode
  keepSearchingSwitch: ReactNode
  drillCard: ReactNode
  playFromHereRow: ReactNode
  drillRow: ReactNode
  openPgnDialog: (event?: SyntheticEvent<HTMLElement>, initialTab?: 'fen' | 'import' | 'export') => void
}

/**
 * The Analysis mode's Analyze tab: the review offer, the coach's reading of
 * the position, the moves, the endgame tablebase, the cloud evaluation, the
 * opening explorer and the engine's lines.
 *
 * Loaded on demand (`App.tsx` imports it lazily), because the app opens in
 * Play. It is fetched in idle time, and `main.tsx` waits for it before the
 * first render when Analysis is what the first screen shows. Its state lives
 * in `App.tsx`, which drives the engine and the board from the same values.
 */
export function AnalyzeTab({
  fen, orientation, openingIntelRef, isMobileLayout, showWdl, analysisExperience, activePreset,
  openingSource, setOpeningSource, openingSpeeds, openingRatingPreset, setOpeningRatingPreset,
  openingAuthToken, setOpeningAuthToken, threatError, lichessOAuthToken, lichessLogin,
  cancelLichessLogin, startLichessLogin, logOutOfLichess, gameTree, boardEnding,
  openingExplorerStatusRef, openingExplorer, opening, activeGoCommand, queueLength, stop,
  tablebaseStatusRef, cloudEvalStatusRef, tablebase, cloudEvalError, cloudEvalMultiPv,
  currentCloudEval, retryCloudEvaluation, cloudEvalStatus, reviewFinishedGame, currentLastBestMove,
  currentLastPonderMove, openingTotals, openingTotalGames, openingTopMoves, currentFenLines,
  coachLine, candidateSearchMoves, isCandidateSearch, positionSource, positionEngineChanged,
  coachEvaluation, coachVerdict, coachBestMove, coachBestMoveIsTablebase, drillAwaitingAnswer,
  coachBestMoveText, coachReplyMove, coachReplyMoveText, coachSource, coachDepthReading,
  coachLineSan, requestThreat, activeThreat, isProbingThreat, currentEngineBestUci,
  engineBookAgreement, coachMoveInsight, toggleOpeningSpeed, applyPreset, runAnalyze,
  analyzeCandidateMoves, analyzeTopBookMoves, mainLineNodes, reviewOffered, searchToStop,
  analyzeIsPrimary, playPvLine, showLinePreview, clearLinePreview, openPgnDialog, isPositionStudy,
  navigateMoveListAndPonder, experienceToggle, keepSearchingSwitch, drillCard, playFromHereRow,
  drillRow,
}: AnalyzeTabProps) {
  return (
    <>
      {analysisExperience === 'beginner' && <AnalysisGuide />}
      {/* The review is the reason most games are brought here, so
          it is offered from this tab until it has run, and while
          on offer it is the primary action, above Analyze. */}
      {reviewOffered && (
        <div className="inline-actions review-offer-row">
          <button
            type="button"
            className="btn-primary review-offer-btn"
            onClick={reviewFinishedGame}
            title="Grade every move, find the turning points, and score the accuracy"
            aria-label="Review this game: grade every move and score the accuracy"
            data-testid="review-offer"
          >
            <IconBarChart /> Review this game
          </button>
        </div>
      )}
      {/* Analyze is always on offer: it starts a search, restarts
          one after a setting changed, takes the engine over from a
          search typed into the console, or wakes a released
          engine. Stop joins it while there is a search to stop,
          including one waiting for that engine to load, though
          not the import sweep's background ones. It is the
          primary action only when it is the next thing to do: not
          beside a review on offer, and not once this position
          already has its reading or a search running for it. */}
      <div className="inline-actions analysis-actions">
        <button type="button" className={analyzeIsPrimary ? 'btn-primary analyze-position-btn' : 'analyze-position-btn'}
          aria-label="Analyze position" onClick={() => runAnalyze()}>
          <IconPlay /> Analyze position
        </button>
        {searchToStop && (
          <button type="button" className="analysis-stop" aria-label="Stop analysis" onClick={stop}>
            <IconStop /> Stop
          </button>
        )}
      </div>
      {!isMobileLayout && playFromHereRow}
      {!isMobileLayout && drillRow}
      {drillCard}
      {experienceToggle}
      {keepSearchingSwitch}
      {isCandidateSearch && !drillAwaitingAnswer && (
        <p className="panel-copy small" role="status" data-testid="candidate-search-notice">
          Searching only {candidateSearchMoves.map(move => bestMoveLabel(fen, move)).join(', ')}.
          {' '}Candidate results do not change the position score or game review.
        </p>
      )}
      <div className="coach-card">
        {/* Headed Coach under the Pro switch, the card contradicted the
            choice made one row above it. */}
        <h3><span className="section-icon"><IconKing /></span> {analysisExperience === 'beginner' ? 'Coach' : 'Position'}</h3>
        {analysisExperience === 'beginner' && coachVerdict && (
          <p className="coach-verdict" role="status">{coachVerdict}</p>
        )}
        <div className="coach-grid">
          <div>
            <span>{analysisExperience === 'beginner' ? 'Position' : 'Evaluation'}{coachSource === 'cloud' ? ' · cloud' : coachSource === 'imported' ? ' · PGN' : ''}</span>
            <strong>{coachEvaluation}</strong>
          </div>
          <div>
            <span>{isCandidateSearch && !coachBestMoveIsTablebase ? 'Best candidate' : 'Best move'}</span>
            <strong title={drillAwaitingAnswer ? undefined : coachBestMove ?? undefined}>{coachBestMoveText}</strong>
          </div>
          <div>
            <span>Reply</span>
            <strong title={drillAwaitingAnswer ? undefined : coachReplyMove ?? undefined}>{coachReplyMoveText}</strong>
          </div>
          <div title={coachDepthReading.title}>
            <span>Position depth</span>
            <strong>{coachDepthReading.label}</strong>
          </div>
        </div>
        {positionSource && !boardEnding && (analysisExperience === 'pro' || positionEngineChanged) && (
          <p className="panel-copy small evaluation-source" data-testid="position-engine-source">
            Position score: {evaluationSourceLabel(positionSource)}.
            {positionEngineChanged && ' Saved reading from a different engine profile.'}
          </p>
        )}
        {coachLine && !boardEnding && !coachBestMoveIsTablebase && !drillAwaitingAnswer && (
          <p className="panel-copy small coach-line-source">
            Candidate line · local engine D{coachLine.depth}
            {isCandidateSearch && ` · Candidate score ${formatWhitePovEvaluation(fen, coachLine.cp, coachLine.mate)}`}
          </p>
        )}
        {/* The Coach line is the one a beginner is most likely to
            want to see played out: the Pro panel's buttons, on a
            shorter line. */}
        {(() => {
          if (boardEnding) return <p>The game is over here. Go back to explore another continuation.</p>
          if (drillAwaitingAnswer) return <p className="panel-copy small">The line is hidden while you find the drill move.</p>
          // See `selectCoachLineSource` for why a stored best move
          // counts as a line.
          const source = selectCoachLineSource({
            fen,
            engineLine: coachLine,
            cloudMoves: currentCloudEval?.pvs[0]?.moves,
            storedBestMove: coachBestMove,
            bestMoveIsTablebase: coachBestMoveIsTablebase,
          })
          const steps = source ? pvLineMoves(source.fen, source.pv, 6) : []
          if (!steps.length) {
            return (
              <p>
                {coachLineSan || 'Start analysis to get a candidate line.'}
              </p>
            )
          }
          const lineFen = source!.fen
          return (
            <p className="pv-moves coach-line-moves">
              {steps.map(step => (
                <button
                  key={`${step.index}-${step.uci}`}
                  type="button"
                  className="pv-move"
                  onClick={() => playPvLine(lineFen, source!.pv, step.index)}
                  onMouseEnter={() => showLinePreview(step, steps)}
                  onMouseLeave={clearLinePreview}
                  onFocus={() => showLinePreview(step, steps)}
                  onBlur={clearLinePreview}
                  title={`Point at ${step.san} to see the position; click to play the line here`}
                  aria-label={`Play this line up to ${step.numbered}`}
                >
                  {step.prefix && <span className="pv-move-number">{step.prefix}</span>}
                  {step.san}
                </button>
              ))}
            </p>
          )
        })()}
        {/* The question a player asks before every move, and the one
            thing the panel could not answer. A null-move search:
            the same position with the other side to move. */}
        {/* Not offered once the game is over, where its only answer
            is "nothing to threaten". Kept for the T key's reply,
            which is the same sentence and needs somewhere to go. */}
        {(!boardEnding || threatError) && (
        <div className="coach-threat">
          {!boardEnding && (
          <button
            type="button"
            className="coach-threat-btn"
            onClick={requestThreat}
            disabled={isProbingThreat}
          >
            <IconAlert /> {isProbingThreat ? 'Reading the threat…' : 'What is threatened?'}
          </button>
          )}
          {activeThreat && (
            <p className="coach-threat-answer" role="status">
              <strong>{activeThreat.san}</strong>
              <span>
                {' is the threat'}
                {analysisExperience === 'pro' ? ` · ${activeThreat.evaluation} after it` : ''}
              </span>
            </p>
          )}
          {threatError && (
            <p className="coach-threat-answer error-copy" role="status">{threatError}</p>
          )}
        </div>
        )}
        {/* The best move's traits ("Center: claims central space") are a
            clue to it, and hidden with it while a drill asks for the move. */}
        {coachMoveInsight && !drillAwaitingAnswer && (
          <div className="coach-insight">
            <div className="coach-tags" role="group" aria-label="Best move traits">
              {coachMoveInsight.tags.map(tag => <span key={tag}>{tag}</span>)}
            </div>
            <p>{coachMoveInsight.summary}</p>
            {analysisExperience === 'pro' && (
              <div className="coach-metrics">
                {coachMoveInsight.gapLabel && <span>Margin {coachMoveInsight.gapLabel}</span>}
                {engineBookAgreement !== null && (
                  <span>Book {engineBookAgreement ? 'match' : 'differs'}</span>
                )}
                {coachBestMove && exactTablebaseMove(tablebase.result) === coachBestMove && <span>TB exact</span>}
              </div>
            )}
          </div>
        )}
        {opening && (
          <p className="coach-opening">
            <strong>{opening.eco}</strong> {opening.name}
          </p>
        )}
      </div>
      {isMobileLayout && playFromHereRow}
      {isMobileLayout && drillRow}
      {/* An empty analysis board is a board waiting for a game. The
          PGN icon in the top bar is one way in; a reader who has
          just arrived should not have to find it. */}
      {mainLineNodes.length <= 1 && !isPositionStudy && (
        <div className="right-section analyze-move-card">
          <h3><span className="section-icon"><IconSwords /></span> Moves</h3>
          <p className="panel-copy small">
            Play moves on the board, type one above, or bring a game in.
          </p>
          <div className="inline-actions">
            <button type="button" onClick={openPgnDialog} title="Paste a PGN, fetch your Lichess or chess.com games, or set up a position">
              <IconDownload /> Import or fetch a game
            </button>
          </div>
        </div>
      )}
      {(mainLineNodes.length > 1 || isPositionStudy) && (
        <div className="right-section analyze-move-card">
          <h3><span className="section-icon"><IconSwords /></span> {isPositionStudy ? 'Position study' : 'Moves'}</h3>
          <MoveListTree
            tree={gameTree}
            onNavigate={navigateMoveListAndPonder}
          />
        </div>
      )}
      {tablebase.eligible && (
        <div className="tablebase-card">
          <h3><span className="section-icon"><IconKing /></span> Endgame Tablebase</h3>
          <p ref={tablebaseStatusRef} tabIndex={-1} role="status"
            className={`panel-copy small command-summary ${tablebase.error ? 'error-copy' : ''}`}>
            {tablebase.status === 'loading' || tablebase.status === 'idle'
              ? `${tablebase.pieceCount} pieces · checking exact result...`
              : tablebase.result
                ? `${tablebase.pieceCount} pieces · ${tablebaseSummary(tablebase.result)}`
                : tablebase.error
                  ? `Tablebase: ${tablebase.error}`
                  : `${tablebase.pieceCount} pieces · no tablebase result`}
          </p>
          {tablebase.status === 'error' && (
            <button type="button" className="remote-retry" onClick={() => {
              tablebaseStatusRef.current?.focus()
              tablebase.retry()
            }}>Retry tablebase</button>
          )}
          {/* Each of these is a move ranked by its result: in a drilled
              endgame, the answer at the top of a list. */}
          {tablebase.result?.moves.length && !drillAwaitingAnswer ? (
            <div className="tablebase-move-list">
              <TablebaseLine key={tablebase.result.fen} result={tablebase.result} />
              <p className="panel-copy small">Choose a move to focus engine analysis.</p>
              {tablebase.result.moves.slice(0, 4).map(move => (
                <button
                  key={move.uci}
                  type="button"
                  className="tablebase-move-row"
                  aria-label={tablebaseMoveActionLabel(move)}
                  title={tablebaseMoveActionLabel(move)}
                  onClick={() => analyzeCandidateMoves([move.uci])}
                >
                  <strong>{move.san}</strong>
                  <span>{tablebaseMoveSummary(move)}</span>
                  {analysisExperience === 'pro' && <span>{move.uci}</span>}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      )}
      {analysisExperience === 'pro' && (
        <>
          <div className="preset-grid">
            {analyzePresets.map(preset => (
              <button
                key={preset.id}
                type="button"
                className={`preset-card ${activePreset === preset.id ? 'active' : ''}`}
                aria-label={`${preset.label}. ${preset.summary}`}
                aria-pressed={activePreset === preset.id}
                onClick={() => applyPreset(preset.id)}
              >
                <strong>{preset.label}</strong>
                <span>{preset.summary}</span>
              </button>
            ))}
          </div>
          <p className="panel-copy small command-summary">
            {activeGoCommand ? `Command: ${activeGoCommand}` : 'Command: idle'} {queueLength > 0 ? `· queue ${queueLength}` : ''}
          </p>
        </>
      )}
      {analysisExperience === 'pro' && (currentCloudEval || cloudEvalStatus === 'loading' || cloudEvalStatus === 'missing' || cloudEvalStatus === 'error') && (
        <div className="cloud-eval-card">
          <h3><span className="section-icon"><IconZap /></span> Cloud Eval</h3>
          <p ref={cloudEvalStatusRef} tabIndex={-1} role="status"
            className={`panel-copy small command-summary ${cloudEvalStatus === 'error' ? 'error-copy' : ''}`}>
            {currentCloudEval
              ? `Lichess cache · D${currentCloudEval.depth} · ${formatCloudNodes(currentCloudEval.knodes)}`
              : cloudEvalStatus === 'loading'
                ? 'Checking Lichess cache…'
                : cloudEvalStatus === 'missing'
                  ? 'No cloud eval for this position.'
                  : `Cloud eval: ${cloudEvalError ?? 'unavailable'}`}
          </p>
          {cloudEvalStatus === 'error' && (
            <button type="button" className="remote-retry" onClick={() => {
              cloudEvalStatusRef.current?.focus()
              retryCloudEvaluation()
            }}>Retry cloud eval</button>
          )}
          {currentCloudEval && !drillAwaitingAnswer && (
            <div className="cloud-line-list">
              {currentCloudEval.pvs.slice(0, cloudEvalMultiPv).map((line, index) => {
                const score = cloudLineToSideToMoveScore(fen, line)
                return (
                  <article key={`${index}-${line.moves.join(' ')}`} className="cloud-line-row">
                    <header>
                      <strong>#{index + 1}</strong>
                      <span>D{currentCloudEval.depth}</span>
                      <span>{formatWhitePovEvaluation(fen, score.cp, score.mate)}</span>
                    </header>
                    <p>{pvToSan(fen, { multipv: index + 1, depth: currentCloudEval.depth, pv: line.moves }) || line.moves.slice(0, 8).join(' ')}</p>
                    <p className="pv-uci">{line.moves.slice(0, 8).join(' ')}</p>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}
      {analysisExperience === 'pro' && (
      <div className="opening-intel-card" ref={openingIntelRef}>
        <div className="opening-intel-head">
          <h3><span className="section-icon"><IconBarChart /></span> Opening Intel</h3>
          <div className="opening-source-toggle" role="group" aria-label="Opening database source">
            {OPENING_SOURCES.map(source => (
              <button
                key={source}
                type="button"
                className={`mode-pill ${openingSource === source ? 'active' : ''}`}
                aria-pressed={openingSource === source}
                onClick={() => setOpeningSource(source)}
              >
                {source === 'masters' ? 'Masters' : 'Lichess'}
              </button>
            ))}
          </div>
        </div>
        {lichessOAuthToken && openingAuthToken === lichessOAuthToken ? (
          <div className="opening-token-meta lichess-login-row">
            <span data-testid="lichess-login-status">Logged in with Lichess for this session.</span>
            <button type="button" onClick={logOutOfLichess}>Log out</button>
          </div>
        ) : (
          <div className="opening-token-meta lichess-login-row">
            {lichessLogin.status === 'waiting' ? (
              <>
                <span role="status">Finish logging in in the Lichess window.</span>
                <button type="button" onClick={cancelLichessLogin}>Cancel</button>
              </>
            ) : (
              <>
                <button type="button" className="btn-primary lichess-login-btn" onClick={startLichessLogin}>
                  Log in with Lichess
                </button>
                <span>The explorer needs it; nothing is saved.</span>
              </>
            )}
          </div>
        )}
        {lichessLogin.error && <p className="panel-copy small error-copy" role="alert">{lichessLogin.error}</p>}
        <label className="engine-option-row">
          <span>Or a token</span>
          <input
            className="opening-token-input"
            type="password"
            value={openingAuthToken}
            aria-label="Lichess API token"
            onChange={event => setOpeningAuthToken(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            placeholder="Session-only API token"
          />
        </label>
        <div className="opening-token-meta">
          <span>Session only; never saved.</span>
          <a href={LICHESS_TOKEN_PAGE_URL} target="_blank" rel="noreferrer">
            Create token
          </a>
        </div>
        {openingSource === 'lichess' && (
          <>
            <div className="opening-speed-toggle" role="group" aria-label="Lichess time controls">
              {OPENING_SPEEDS.map(speed => (
                <button
                  key={speed}
                  type="button"
                  className={`mode-pill ${openingSpeeds.includes(speed) ? 'active' : ''}`}
                  aria-pressed={openingSpeeds.includes(speed)}
                  onClick={() => toggleOpeningSpeed(speed)}
                >
                  {speed}
                </button>
              ))}
            </div>
            <label className="engine-option-row">
              <span>Rating bucket</span>
              <select
                value={openingRatingPreset}
                aria-label="Opening rating bucket"
                onChange={event => setOpeningRatingPreset(event.target.value as OpeningRatingPresetId)}
              >
                {OPENING_RATING_PRESETS.map(preset => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <p ref={openingExplorerStatusRef} tabIndex={-1} role="status"
          className={`panel-copy small ${!openingExplorer.data && openingExplorer.error ? 'error-copy' : openingExplorer.authRequired ? 'warning-copy' : ''}`}>
          {openingExplorer.data
            ? openingExplorer.data.opening
              ? `${openingExplorer.data.opening.eco} · ${openingExplorer.data.opening.name}`
              : 'No named opening at this position.'
            : openingExplorer.loading
              ? 'Loading opening database...'
              : openingExplorer.authRequired
                ? 'Opening Explorer requires a Lichess token. Create a personal token with no scopes; local ECO names stay available offline.'
                : openingExplorer.error ? `Opening DB: ${openingExplorer.error}` : ''}
        </p>
        {openingExplorer.error && !openingExplorer.data && (
          <button type="button" className="remote-retry" onClick={() => {
            openingExplorerStatusRef.current?.focus()
            openingExplorer.retry()
          }}>Retry opening database</button>
        )}
        {openingExplorer.data && (
          <>
            <p className="panel-copy small command-summary">
              Games {openingTotalGames.toLocaleString()} · White {percentage(openingTotals?.white ?? 0, openingTotalGames).toFixed(1)}% ·
              Draw {percentage(openingTotals?.draws ?? 0, openingTotalGames).toFixed(1)}% ·
              Black {percentage(openingTotals?.black ?? 0, openingTotalGames).toFixed(1)}%
            </p>
            {engineBookAgreement !== null && !drillAwaitingAnswer && (
              <p className="panel-copy small">
                Engine/book agreement: {engineBookAgreement ? 'yes' : 'no'}{currentEngineBestUci ? ` (${currentEngineBestUci})` : ''}
              </p>
            )}
            {/* Ranked by how often each is played: drilling an opening,
                the move at the top is usually the one being asked for. */}
            {openingTopMoves.length > 0 && drillAwaitingAnswer && (
              <p className="panel-copy small">The book moves are hidden while you find the drill move.</p>
            )}
            {openingTopMoves.length > 0 && !drillAwaitingAnswer && (
              <div className="opening-move-list">
                {openingTopMoves.map(move => {
                  const games = openingMoveGameCount(move)
                  return (
                    <button
                      key={move.uci}
                      type="button"
                      className="opening-move-row"
                      aria-label={openingMoveActionLabel(
                        move.san,
                        games,
                        percentage(games, openingTotalGames),
                      )}
                      title={openingMoveActionLabel(
                        move.san,
                        games,
                        percentage(games, openingTotalGames),
                      )}
                      onClick={() => analyzeCandidateMoves([move.uci])}
                    >
                      <strong>{move.san}</strong>
                      <span>{percentage(games, openingTotalGames).toFixed(1)}%</span>
                      <span>{games.toLocaleString()}</span>
                    </button>
                  )
                })}
              </div>
            )}
            {openingTopMoves.length > 0 && !drillAwaitingAnswer && (
              <button type="button" onClick={analyzeTopBookMoves}>
                Analyze top book moves
              </button>
            )}
          </>
        )}
      </div>
      )}
      <div className="pv-list">
        <h3><span className="section-icon"><IconSearch /></span> {isCandidateSearch ? 'Candidate lines' : 'Lines'}</h3>
        {drillAwaitingAnswer ? (
          <p className="panel-copy small">Hidden while you find the drill move.</p>
        ) : (<>
        {currentFenLines.length === 0 && !activeGoCommand && !currentLastBestMove && (
          <div className="empty-state">
            <span className="empty-state-icon" aria-hidden="true"><IconSearch /></span>
            {/* Two quite different empty states. With a cloud eval
                in hand the Coach card above is already showing a
                line, and "start analysis" reads as a contradiction
                rather than as an offer. */}
            <p>
              {coachSource === 'cloud'
                ? 'Lichess had this position analysed already, and the Coach card is showing it. Analyze to search it here.'
                : 'Start analysis to see principal variation lines here.'}
            </p>
          </div>
        )}
        {currentFenLines
          .slice(0, analysisExperience === 'beginner' ? 2 : undefined)
          .map(line => (
            <article key={`${line.multipv}-${line.depth}-${line.pv[0] ?? 'pv'}`}>
              <header>
                <strong>#{line.multipv}</strong>
                <span>D{line.depth}</span>
                <span>{formatWhitePovEvaluation(line.fen ?? fen, line.cp, line.mate)}</span>
              </header>
              {(() => {
                const lineFen = line.fen ?? fen
                const steps = pvLineMoves(lineFen, line.pv, 8)
                if (!steps.length) {
                  return <p>{line.pv.slice(0, 8).join(' ')}</p>
                }
                return (
                  <p className="pv-moves">
                    {steps.map(step => (
                      <button
                        key={`${step.index}-${step.uci}`}
                        type="button"
                        className="pv-move"
                        onClick={() => playPvLine(lineFen, line.pv, step.index)}
                        onMouseEnter={() => showLinePreview(step, steps)}
                        onMouseLeave={clearLinePreview}
                        onFocus={() => showLinePreview(step, steps)}
                        onBlur={clearLinePreview}
                        title={`Point at ${step.san} to see the position; click to play the line here`}
                        aria-label={`Play this line up to ${step.numbered}`}
                      >
                        {step.prefix && <span className="pv-move-number">{step.prefix}</span>}
                        {step.san}
                      </button>
                    ))}
                  </p>
                )
              })()}
              {analysisExperience === 'pro' && (
                <p className="pv-uci">{line.pv.slice(0, 8).join(' ')}</p>
              )}
              {showWdl && line.wdl && (
                <HorizontalWdlBar fen={line.fen ?? fen} wdl={line.wdl} orientation={orientation} />
              )}
            </article>
          ))}
        {currentLastPonderMove && (
          <p className="best-move" title={currentLastPonderMove}>
            Expected reply: {ponderMoveLabel(fen, currentLastBestMove, currentLastPonderMove)}
          </p>
        )}
        </>)}
      </div>
    </>
  )
}
