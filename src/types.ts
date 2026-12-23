/** Фото: адреса, розміри (0, якщо ще невідомі) і підпис. */
export type ImageItem = { src: string; width: number; height: number; caption: string };

/** Дані передогляду посилання. Беруться під час збірки, тому браузер відвідувача чужих скриптів не вантажить. */
export type Preview = {
  site: string;
  title: string;
  text: string;
  image: string;
  /** Квадратний значок спільноти замість широкого зображення. */
  icon: string;
  meta: string;
  action: string;
  /** SVG-шлях логотипа сервісу (viewBox 0 0 24 24), якщо він відомий. */
  logo?: string;
};

export type Block =
  | { type: "text"; html: string }
  | { type: "images"; items: ImageItem[] }
  | { type: "carousel"; items: ImageItem[] }
  | { type: "link"; url: string; title: string; preview?: Preview }
  | { type: "embed"; title: string; blocks: Block[] }
  | { type: "video"; provider: "youtube" | "vimeo"; id: string; caption: string }
  | { type: "videoFile"; src: string; caption: string }
  | { type: "flow"; source: string }
  | { type: "error"; message: string };

/** Пост: один файл .md усередині продукту, один відділ його сторінки. */
export type Post = { id: string; title: string; date: string; cover?: Block; blocks: Block[] };

/** Стан продукту, кольоровий кружок на картці. */
export type Status = "paused" | "active" | "done" | "cancelled";

/** Продукт (субрепозиторій): папка з product.md, має власну сторінку. */
export type Product = {
  /** Свій репозиторій: папка, у якій лежить продукт. Від нього залежить адреса. */
  repo: string;
  /** Усі репозиторії, де показується картка: свій перший, далі поле sections. */
  sections: string[];
  slug: string;
  /** Адреса без basePath: її додає роутер сайту. */
  href: string;
  title: string;
  summary: string;
  sample: boolean;
  status?: Status;
  stack: string[];
  facts: { label: string; value: string }[];
  links: { label: string; href: string }[];
  related: string[];
  cover?: Block;
  lead: Block[];
  posts: Post[];
};

/** Репозиторій: категорія на руллері. products містить і продукти інших репозиторіїв, що назвали цей у sections (у них repo інший). */
export type Repo = { slug: string; title: string; products: Product[] };

/** Звідки розбір бере файли: з диска, з редактора чи з GitHub. Кидає помилку, якщо файлу немає. */
export type Source = {
  /** Назва для повідомлень про помилки. */
  name: string;
  /** Помилка зупиняє розбір. Інакше стає видимим блоком. */
  strict: boolean;
  image: (file: string) => { src: string; width: number; height: number };
  video: (file: string) => string;
  /** Префікс для адрес, що починаються з «/», у тексті Markdown (basePath сайту). */
  base?: string;
};
