
type Props = { src: string; width: number; height: number; alt: string; className?: string; loading?: "lazy" | "eager"; /** Лишається для сумісності: без серверної оптимізації srcset немає. */ sizes?: string };

/**
 * Фото без серверної оптимізації: статичний сайт і редактор її не мають.
 * Розміри тримають місце: справжні або, якщо невідомі, 16:9.
 */
export function Picture({ src, width, height, alt, className = "", loading = "lazy" }: Props) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width || 1600} height={height || 900} loading={loading} decoding="async" className={className} />
  );
}
