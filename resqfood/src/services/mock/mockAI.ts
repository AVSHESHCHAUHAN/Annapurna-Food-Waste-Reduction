import { matchRecipes, type RecipeMatch } from '../../utils/recipeMatch';
import { freshnessOf, daysUntil, expiryLabel } from '../../utils/dates';
import { CATEGORIES } from '../../constants/categories';
import type { FoodItem } from '../../types';

/**
 * Demo-mode Annapurna AI.
 *
 * This is a rule-based assistant, not a language model — but every answer
 * is computed from the user's real inventory, so it says true things about
 * their actual food rather than generic filler. When a real model is
 * connected the interface stays the same; only the implementation changes.
 *
 * It never tells anyone that food past its date is safe. Where the question
 * touches on that, it hands the judgement back to the packaging.
 */

export type AIReply = {
  text: string;
  /** Recipes attached to the answer, rendered as cards under the message. */
  recipes?: RecipeMatch[];
  /** Inventory items the answer refers to, rendered as a compact list. */
  items?: FoodItem[];
};

const delay = (ms = 900) => new Promise((resolve) => setTimeout(resolve, ms));

export const SUGGESTED_PROMPTS = [
  'What should I use first?',
  'What can I cook right now?',
  'What is expiring this week?',
  'What should I buy less of?',
  'How much food am I saving?',
] as const;

function active(items: FoodItem[]) {
  return items.filter((i) => !i.consumed);
}

function list(items: FoodItem[], max = 5): string {
  const names = items.slice(0, max).map((i) => i.name.toLowerCase());
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  const rest = items.length > max ? ` and ${items.length - max} more` : '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}${rest}`;
}

/** For when a generated list starts a sentence. */
function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function urgentItems(items: FoodItem[]) {
  return active(items)
    .filter((i) => freshnessOf(i.expiryDate) !== 'fresh')
    .sort((a, b) => daysUntil(a.expiryDate) - daysUntil(b.expiryDate));
}

/* ------------------------------ Intents ------------------------------ */

function answerUseFirst(items: FoodItem[]): AIReply {
  const urgent = urgentItems(items);
  if (urgent.length === 0) {
    return {
      text: active(items).length
        ? 'Nothing is close to its date right now — everything in your kitchen has a few days left. Worth checking back tomorrow.'
        : 'There is nothing in your inventory yet. Add a few things and I can tell you what to use first.',
    };
  }

  const past = urgent.filter((i) => freshnessOf(i.expiryDate) === 'expired');
  const soon = urgent.filter((i) => freshnessOf(i.expiryDate) === 'expiring');

  let text = '';
  if (soon.length) {
    text += `Start with ${list(soon)}. ${soon.length === 1 ? 'It is' : 'They are'} closest to the date.`;
  }
  if (past.length) {
    text += `${text ? '\n\n' : ''}${sentenceCase(list(past))} ${past.length === 1 ? 'is' : 'are'} past the date you recorded. Have a look and a smell before deciding — the packaging and how it was stored matter more than the date alone.`;
  }

  return { text, items: urgent.slice(0, 6) };
}

function answerCook(items: FoodItem[]): AIReply {
  const matches = matchRecipes(items, 4);
  if (matches.length === 0) {
    return {
      text: active(items).length
        ? "I could not put a full recipe together from what is logged. Add a few more staples and try again — or tell me what you actually have and I'll work from that."
        : 'Add what is in your kitchen first, then I can suggest something built around it.',
    };
  }

  const top = matches[0];
  const urgentNote = top.urgent.length
    ? ` It uses ${list(top.urgent, 3)}, which ${top.urgent.length === 1 ? 'needs' : 'need'} using soon.`
    : '';

  return {
    text: `Here is what I would make with what you have.${urgentNote}`,
    recipes: matches,
  };
}

function answerExpiringThisWeek(items: FoodItem[]): AIReply {
  const week = active(items)
    .filter((i) => {
      const d = daysUntil(i.expiryDate);
      return d >= 0 && d <= 7;
    })
    .sort((a, b) => daysUntil(a.expiryDate) - daysUntil(b.expiryDate));

  if (week.length === 0) {
    return { text: 'Nothing is due in the next seven days. Your kitchen is in good shape.' };
  }

  const lines = week
    .slice(0, 8)
    .map((i) => `• ${i.name} — ${expiryLabel(i.expiryDate).toLowerCase()}`)
    .join('\n');

  return {
    text: `${week.length} ${week.length === 1 ? 'item is' : 'items are'} due in the next week:\n\n${lines}`,
    items: week.slice(0, 8),
  };
}

function answerBuyLess(items: FoodItem[]): AIReply {
  // "Buy less of" is answered from what actually went past its date, by
  // category — not from a generic list of commonly wasted food.
  const expired = items.filter((i) => !i.consumed && freshnessOf(i.expiryDate) === 'expired');

  if (expired.length === 0) {
    return {
      text: 'Nothing in your inventory has gone past its date, so there is nothing I would tell you to cut back on yet. Ask me again once there is more history.',
    };
  }

  const byCategory = new Map<string, number>();
  for (const item of expired) {
    byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + 1);
  }
  const ranked = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const [topCategory, count] = ranked[0];
  const label = CATEGORIES[topCategory as keyof typeof CATEGORIES].label.toLowerCase();

  return {
    text: `Going on what has gone past its date: ${label} is where you are losing most — ${count} ${count === 1 ? 'item' : 'items'} so far. Buying smaller amounts more often would likely help there.\n\nThat is a small sample, though. It will get more useful the longer you track.`,
    items: expired.slice(0, 5),
  };
}

function answerImpact(items: FoodItem[]): AIReply {
  const consumed = items.filter((i) => i.consumed);
  const value = consumed.reduce((sum, i) => sum + (i.price ?? 0), 0);

  if (consumed.length === 0) {
    return {
      text: 'Nothing is counted yet — I only count items you mark as used, so the number means something. Mark a few off as you get through them and this will fill in.',
    };
  }

  return {
    text: `You have marked ${consumed.length} ${consumed.length === 1 ? 'item' : 'items'} as used${value > 0 ? `, worth about ₹${value}` : ''}. That is food that got eaten instead of thrown away.\n\nI only count what you have actually ticked off — nothing here is estimated.`,
  };
}

function answerDonate(items: FoodItem[]): AIReply {
  const candidates = active(items)
    .filter((i) => {
      const d = daysUntil(i.expiryDate);
      return d >= 1 && d <= 5;
    })
    .sort((a, b) => daysUntil(b.expiryDate) - daysUntil(a.expiryDate));

  if (candidates.length === 0) {
    return {
      text: 'Nothing looks like an obvious thing to pass on right now — either it needs using today, or it has plenty of time left.',
    };
  }

  return {
    text: `${sentenceCase(list(candidates, 3))} would be the ones to offer — still well within date, but more than you are likely to get through. Sharing it goes live in the next phase.`,
    items: candidates.slice(0, 5),
  };
}

function answerFallback(items: FoodItem[]): AIReply {
  const urgent = urgentItems(items);
  return {
    text:
      'I can help with what to use first, what to cook with what you have, what is expiring, and how much you are saving.' +
      (urgent.length
        ? `\n\nRight now the pressing thing is ${list(urgent, 2)}.`
        : '\n\nNothing is urgent in your kitchen at the moment.'),
  };
}

/* ------------------------------ Router ------------------------------ */

export const mockAI = {
  async ask(question: string, items: FoodItem[]): Promise<AIReply> {
    await delay(700 + Math.random() * 500);
    const q = question.toLowerCase();

    if (/(cook|recipe|make|dinner|lunch|meal)/.test(q)) return answerCook(items);
    if (/(use first|eat first|priority|what should i use)/.test(q)) return answerUseFirst(items);
    if (/(expir|going off|going bad|week|soon)/.test(q)) return answerExpiringThisWeek(items);
    if (/(buy less|buying|shop|waste most|wasting)/.test(q)) return answerBuyLess(items);
    if (/(saving|saved|impact|how much)/.test(q)) return answerImpact(items);
    if (/(donate|give away|share)/.test(q)) return answerDonate(items);

    return answerFallback(items);
  },

  async recipes(items: FoodItem[]): Promise<RecipeMatch[]> {
    await delay(800);
    return matchRecipes(items, 6);
  },
};
