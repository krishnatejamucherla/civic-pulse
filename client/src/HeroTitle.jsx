import { useEffect, useState } from 'react';

const LINE_ONE = 'Make your city better,';
const LINE_TWO = ' one report at a time.';
const FULL_TEXT = LINE_ONE + LINE_TWO;

/**
 * Types the hero headline letter by letter.
 * Pass a different `restartKey` (e.g. the user's email) to replay it,
 * which is how it replays after login.
 */
export default function HeroTitle({ restartKey = 'guest', speed = 28 }) {
  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const [count, setCount] = useState(reduceMotion ? FULL_TEXT.length : 0);

  useEffect(() => {
    if (reduceMotion) {
      setCount(FULL_TEXT.length);
      return;
    }

    setCount(0);

    const timer = setInterval(() => {
      setCount((current) => {
        if (current >= FULL_TEXT.length) {
          clearInterval(timer);
          return current;
        }
        return current + 1;
      });
    }, speed);

    return () => clearInterval(timer);
  }, [restartKey, speed, reduceMotion]);

  const typed = FULL_TEXT.slice(0, count);
  const partOne = typed.slice(0, LINE_ONE.length);
  const partTwo = typed.slice(LINE_ONE.length);
  const finished = count >= FULL_TEXT.length;

  return (
    <h1 className="hero-title" aria-label={FULL_TEXT}>
      {/* Invisible full text keeps the box size fixed while typing */}
      <span className="hero-title-ghost" aria-hidden="true">
        {LINE_ONE}
        <span>{LINE_TWO}</span>
      </span>

      <span className="hero-title-typed" aria-hidden="true">
        {partOne}
        {partTwo && <span>{partTwo}</span>}
        <i className={`type-caret ${finished ? 'done' : ''}`} />
      </span>
    </h1>
  );
}