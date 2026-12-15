// Original slanted racing lettering. Outlines and cutouts scale with the title.
export default function Wordmark() {
  const e = 'M0 0H57V15H19V25H51V40H19V51H57V66H0Z';
  const r = 'M0 0H48L59 11V32L48 43H44L61 66H38L22 43H19V66H0ZM19 15V28H38L40 26V17L38 15Z';
  return (
    <h1 className="tb-logo">
      <svg viewBox="0 0 492 175" role="img" aria-label="TIDE BREAKER">
        <defs>
          <g id="tb-letters" fillRule="evenodd">
            <g transform="scale(1.32)">
              <path d="M0 0H66V16H44V66H22V16H0Z M71 0H92V66H71Z M98 0H149L162 13V53L149 66H98Z M119 16V50H138L141 47V19L138 16Z" />
              <path d={e} transform="translate(168)" />
            </g>
            <path transform="translate(0,94)" d="M0 0H49L58 9V26L51 32L60 40V56L50 66H0ZM19 14V26H37L39 24V16L37 14ZM19 39V52H38L40 50V41L38 39Z" />
            <path transform="translate(65,94)" d={r} />
            <path transform="translate(130,94)" d={e} />
            <path transform="translate(189,94)" d="M0 66L23 0H50L73 66H52L49 55H24L21 66ZM29 40H44L37 16Z" />
            <path transform="translate(266,94)" d="M0 0H19V25H23L41 0H64L39 32L64 66H40L22 40H19V66H0Z" />
            <path transform="translate(333,94)" d={e} />
            <path transform="translate(395,94)" d={r} />
          </g>
        </defs>
        <g transform="translate(46 3) skewX(-14)">
          <use href="#tb-letters" fill="#032d53" stroke="#032d53" strokeWidth="4" y="6" />
          <use href="#tb-letters" fill="#fffdf3" />
          <path fill="#ff5825" d="M333 0H374L346 87H305Z" />
          <path fill="#ff862d" d="M384 0H410L382 87H356Z" />
          <path fill="#ffb635" d="M420 0H435L407 87H392Z" />
        </g>
      </svg>
      <span>タイドブレイカー</span>
    </h1>
  );
}
