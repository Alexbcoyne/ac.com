// The rules and the HTML for tic-tac-toe, shared by the server and the page.
// One board for everyone. The World is O and moves first, Alex is X.

export type Mark = 'X' | 'O';
export type Result = 'alex' | 'world' | 'draw';
export interface Score { alex: number; world: number; draws: number }
export interface GameView { board: string; score: Score; last?: Result }

export const EMPTY = '.........';
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

const count = (board: string, mark: Mark) => board.split(mark).length - 1;
export const turn = (board: string): Mark => (count(board, 'O') > count(board, 'X') ? 'X' : 'O');

export function resultOf(board: string): Result | null {
  const line = LINES.find(([a, b, c]) => board[a] !== '.' && board[a] === board[b] && board[a] === board[c]);
  if (line) return board[line[0]] === 'X' ? 'alex' : 'world';
  return board.includes('.') ? null : 'draw';
}

export const isSquare = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 8;

export const scoreText = ({ alex, world, draws }: Score) => `Alex ${alex} · World ${world} · Draws ${draws}`;

export function statusText({ board, last }: GameView): string {
  const result = resultOf(board);
  if (result === 'alex') return 'Alex wins. A new game starts in a few seconds.';
  if (result === 'world') return 'The world wins! A new game starts in a few seconds.';
  if (result === 'draw') return 'A draw. A new game starts in a few seconds.';
  if (turn(board) === 'X') return "Alex's move. Alex plays from Slack, so it can take a while.";
  const before = { alex: 'Alex won the last one. ', world: 'The world won the last one. ', draw: 'The last one was a draw. ' };
  return `${board === EMPTY && last ? before[last] : ''}Your move for the world, playing O. First come, first served.`;
}

export const canPlay = (board: string, square: number) => board[square] === '.' && turn(board) === 'O' && !resultOf(board);

export const squareLabel = (board: string, i: number) => `Square ${i + 1}, ${board[i] === '.' ? 'empty' : board[i]}`;

/** The whole panel. Leave `view` out if the game can't be reached. Buttons wake up when the script runs. */
export function gamePanel(view?: GameView): string {
  const board = view?.board ?? EMPTY;
  const squares = Array.from(board, (mark, i) =>
    `<button type="button" disabled data-square="${i}" aria-label="${squareLabel(board, i)}">${mark === '.' ? '' : mark}</button>`).join('');
  return `<div class="board" role="group" aria-label="Tic-tac-toe board">${squares}</div><div class="text"><div class="big" data-score>${view ? scoreText(view.score) : 'Alex vs the world'}</div><p class="muted" role="status" data-status>${view ? statusText(view) : "The game can't be reached right now."}</p></div>`;
}
