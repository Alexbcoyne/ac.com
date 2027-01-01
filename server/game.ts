import { EMPTY, resultOf, turn, type GameView, type Mark, type Score } from '../src/lib/game';
import { readSetting } from './tokens';

export interface Game extends GameView { endedAt?: number; event?: string }

/** The live site's score when the rebuild was made. Used until the first move is saved. */
export const START: Score = { alex: 3, world: 0, draws: 5 };
const PAUSE = 10_000;

/** The game as it stands, with the exact text it was read from so a save can tell if it has changed. */
export async function loadGame(db: D1Database, now = Date.now()): Promise<{ raw: string | null; game: Game }> {
  const raw = await readSetting(db, 'game');
  const game = raw ? (JSON.parse(raw) as Game) : { board: EMPTY, score: START };
  // A finished game stays up for 10 seconds, then the board clears.
  if (game.endedAt && now - game.endedAt >= PAUSE) return { raw, game: { ...game, board: EMPTY, endedAt: undefined } };
  return { raw, game };
}

/** Save only if nobody else has moved since it was read. */
export async function saveGame(db: D1Database, raw: string | null, game: Game): Promise<string | null> {
  const next = JSON.stringify(game);
  const saved = raw === null
    ? await db.prepare("INSERT INTO settings (name, value) VALUES ('game', ?) ON CONFLICT (name) DO NOTHING").bind(next).run()
    : await db.prepare("UPDATE settings SET value = ? WHERE name = 'game' AND value = ?").bind(next, raw).run();
  return saved.meta.changes ? next : null;
}

export type Problem = 'over' | 'turn' | 'taken';

export function play(game: Game, mark: Mark, square: number, now = Date.now()): Game | Problem {
  if (resultOf(game.board)) return 'over';
  if (turn(game.board) !== mark) return 'turn';
  if (game.board[square] !== '.') return 'taken';
  const board = game.board.slice(0, square) + mark + game.board.slice(square + 1);
  const result = resultOf(board);
  if (!result) return { ...game, board };
  const score = { ...game.score };
  score[result === 'draw' ? 'draws' : result]++;
  return { ...game, board, score, last: result, endedAt: now };
}

export const view = ({ board, score, last }: Game): GameView => ({ board, score, last });

export const PLACES = ['top-left', 'top-center', 'top-right', 'middle-left', 'center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right'];

/** The board for Slack, with numbers in the free squares. */
export function slackBoard(board: string): string {
  const c = Array.from(board, (mark, i) => (mark === '.' ? i : mark));
  return ['```', `${c[0]} | ${c[1]} | ${c[2]}`, '---------', `${c[3]} | ${c[4]} | ${c[5]}`, '---------', `${c[6]} | ${c[7]} | ${c[8]}`, '```'].join('\n');
}
