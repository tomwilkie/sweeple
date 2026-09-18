import styles from './App.module.css';

/** The familiar diagonal (UX-10), after Tim Holman's github-corners. */
export function GitHubCorner({ href }: { readonly href: string }) {
  return (
    <a
      className={styles.corner}
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      aria-label="This game on GitHub"
      id="github-corner"
    >
      <svg viewBox="0 0 250 250" width="100%" height="100%" aria-hidden="true">
        <path d="M0,0 L115,115 L130,115 L142,142 L250,250 L250,0 Z" />
        <path
          className={styles.cornerArm}
          d="M128.3,109.0 C113.8,99.7 119.0,89.6 119.0,89.6 C122.0,82.7 120.5,78.6 120.5,78.6 C119.2,72.0 123.4,76.3 123.4,76.3 C127.3,80.9 125.5,87.3 125.5,87.3 C122.9,97.6 130.6,101.9 134.4,103.2"
          fill="currentColor"
          style={{ transformOrigin: '130px 106px' }}
        />
        <path
          d="M115.0,115.0 C114.9,115.1 118.7,116.5 119.8,115.4 L133.7,101.8 C136.9,99.2 139.9,98.4 142.2,98.6 C133.8,88.0 127.5,74.4 143.8,58.0 C148.5,53.4 154.0,51.2 159.7,51.0 C160.3,49.4 163.2,43.6 171.4,40.1 C171.4,40.1 176.1,42.5 178.8,56.2 C183.1,58.4 187.2,61.1 190.9,64.4 C194.6,67.6 197.7,71.3 200.3,75.2 C214.7,77.7 217.4,82.9 217.4,82.9 C213.0,90.7 207.0,93.2 205.4,93.7 C205.1,99.4 202.7,104.8 197.9,109.4 C181.1,125.5 168.0,119.3 157.6,111.2 C157.8,113.7 156.8,116.9 154.1,119.9 L140.2,133.5 C139.1,134.6 140.4,138.4 140.5,138.3 Z"
          fill="currentColor"
        />
      </svg>
    </a>
  );
}
