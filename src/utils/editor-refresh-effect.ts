import { StateEffect, type Transaction } from '@codemirror/state';
import type { ViewUpdate } from '@codemirror/view';

/**
 * Signal editor decoration plugins to rebuild without touching `selection`.
 * Dispatching `{ selection: state.selection }` marks `update.selectionSet`,
 * which makes CodeMirror 6 tear down active IME compositions and collapse the
 * DOM selection on indented lines.
 *
 * Lives in `utils/` so both `src/view/` and `src/logseq-style/` editor
 * extensions can subscribe without crossing module-layer boundaries.
 */
export const refreshEditorDecorationsEffect = StateEffect.define<null>();

export function hasRefreshEditorDecorationsEffect(update: ViewUpdate): boolean {
  const transactions = update.transactions as
    readonly Transaction[] | undefined;
  if (!transactions || typeof transactions.some !== 'function') return false;
  return transactions.some((tr: Transaction) =>
    tr.effects.some((effect) => effect.is(refreshEditorDecorationsEffect)),
  );
}
