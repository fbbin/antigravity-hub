const RESET = '\x1b[0m';

const ansi = (code: string) => (text: string) => `\x1b[${code}m${text}${RESET}`;

export const c = {
  bold: ansi('1'),
  dim: ansi('2'),
  red: ansi('31'),
  green: ansi('32'),
  yellow: ansi('33'),
  blue: ansi('34'),
  magenta: ansi('35'),
  cyan: ansi('36'),
  white: ansi('37'),
  gray: ansi('90'),
  brightRed: ansi('91'),
  brightGreen: ansi('92'),
  brightYellow: ansi('93'),
  brightBlue: ansi('94'),
  brightMagenta: ansi('95'),
  brightCyan: ansi('96'),
  boldCyan: ansi('1;36'),
  boldYellow: ansi('1;33'),
  boldGreen: ansi('1;32'),
  boldRed: ansi('1;31'),
  boldMagenta: ansi('1;35'),
};

export function colorByPercentUsed(percent: number): (text: string) => string {
  if (percent >= 80) return c.brightRed;
  if (percent >= 60) return c.brightYellow;
  return c.brightGreen;
}

export function colorByRemainingFraction(fraction: number): (text: string) => string {
  if (fraction <= 0.15) return c.brightRed;
  if (fraction <= 0.35) return c.brightYellow;
  return c.brightGreen;
}
