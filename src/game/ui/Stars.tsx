import css from './ui.module.css';

export function Stars({ count, large }: { count: number; large?: boolean }) {
  return (
    <span className={large ? css.starsLarge : css.stars} role="img" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <svg key={n} viewBox="0 0 20 20" data-on={n <= count}>
          <path d="M10 1.6l2.5 5.4 5.9.7-4.4 4 1.2 5.8L10 14.6l-5.2 2.9 1.2-5.8-4.4-4 5.9-.7z" />
        </svg>
      ))}
    </span>
  );
}
