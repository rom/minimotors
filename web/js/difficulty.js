// The six difficulty levels. They change the computer drivers (pace,
// mistakes, use of nitro, how hard they push back when you lead) and how
// much help the human drivers get. Scores are multiplied by `mult`, so
// the top-10 lists of the harder levels are worth more.
import { N_ } from './i18n.js';

export const DIFFICULTIES = [
  { id: 'super-easy', name: N_('Super Easy'), short: 'S.Easy', color: '#7ee06a', mult: 0.5,
    ai: 0.72, spread: 0.05, mistakes: 0.22, nitro: 0, rubber: 0.18, aggression: 0, assist: 0.45, playerGrip: 1.12,
    blurb: N_('Relaxed computer drivers and strong steering help. Perfect for learning.') },
  { id: 'easy', name: N_('Easy'), short: 'Easy', color: '#b6e35a', mult: 0.75,
    ai: 0.81, spread: 0.05, mistakes: 0.14, nitro: 0.2, rubber: 0.12, aggression: 0.1, assist: 0.25, playerGrip: 1.06,
    blurb: N_('Gentle opponents and a little steering help.') },
  { id: 'normal', name: N_('Normal'), short: 'Normal', color: '#ffd23f', mult: 1,
    ai: 0.89, spread: 0.04, mistakes: 0.08, nitro: 0.5, rubber: 0.06, aggression: 0.3, assist: 0, playerGrip: 1,
    blurb: N_('A fair fight. Drift into corners to charge your nitro.') },
  { id: 'hard', name: N_('Hard'), short: 'Hard', color: '#ff9f3f', mult: 1.25,
    ai: 0.95, spread: 0.03, mistakes: 0.04, nitro: 0.8, rubber: 0.03, aggression: 0.5, assist: 0, playerGrip: 1,
    blurb: N_('Quick, tidy opponents who use their nitro well.') },
  { id: 'super-hard', name: N_('Super Hard'), short: 'S.Hard', color: '#ff5f3f', mult: 1.5,
    ai: 0.995, spread: 0.02, mistakes: 0.02, nitro: 1, rubber: 0, aggression: 0.7, assist: 0, playerGrip: 1,
    blurb: N_('Opponents on the limit. Every mistake costs a place.') },
  { id: 'insane', name: N_('Insane'), short: 'Insane', color: '#ff2fa0', mult: 2,
    ai: 1.045, spread: 0.01, mistakes: 0.005, nitro: 1, rubber: -0.04, aggression: 1, assist: 0, playerGrip: 1,
    blurb: N_('Faster than you, never tired and they push. Good luck.') },
];

export function difficulty(id) {
  return DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[2];
}
