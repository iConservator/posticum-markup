import fs from "node:fs";
import path from "node:path";
import { imageSize } from "image-size";
import { IMAGE, MEDIA, natural, readFront, relatedOf, text, toPost, toProduct } from "./parse";
import type { Block, Post, Product, Repo, Source } from "./types";

/** Читання вмісту з диска. Працює лише в Node: на сайті під час збірки та в розробці. */
export type LoaderOptions = {
  /** Папка вмісту (content/). */
  root: string;
  /** Папка public сайту: туди копіюються фото й відео, там лежить аватар. */
  publicDir: string;
  /** basePath сайту, наприклад «/my-wiki». Порожній для власного домену. */
  base?: string;
  /** Розробка: чернетки видно, медіа копіюється одразу, помилки стають блоками. */
  dev?: boolean;
};

export function createLoader({ root, publicDir, base = "", dev = false }: LoaderOptions) {
  const mediaDir = path.join(publicDir, "media");
  const url = (rel: string) => `${base}/media/` + rel.split(path.sep).map(encodeURIComponent).join("/");

  function localFile(dir: string, file: string): string {
    const from = path.join(dir, file);
    if (!fs.existsSync(from)) throw new Error(`Не знайдено файл «${file}» у ${path.relative(process.cwd(), dir)}`);
    const rel = path.relative(root, from);
    if (dev) {
      // У розробці копіюємо одразу, щоб нове фото було видно після оновлення сторінки.
      const to = path.join(mediaDir, rel);
      if (!fs.existsSync(to) || fs.statSync(to).mtimeMs < fs.statSync(from).mtimeMs) {
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(from, to);
      }
    }
    return url(rel);
  }

  const size = (file: string) => {
    const s = imageSize(fs.readFileSync(file));
    // Фото з телефону зберігають поворот в EXIF: орієнтації 5–8 міняють сторони місцями.
    const turned = (s.orientation ?? 1) >= 5;
    return { width: (turned ? s.height : s.width) ?? 0, height: (turned ? s.width : s.height) ?? 0 };
  };

  const disk = (dir: string): Source => ({
    name: path.relative(process.cwd(), dir),
    strict: !dev,
    base,
    video: (file) => localFile(dir, file),
    image: (file) => ({ src: localFile(dir, file), ...size(path.join(dir, file)) }),
  });

  const read = (...parts: string[]) => {
    const file = path.join(root, ...parts);
    return readFront(path.relative(process.cwd(), file), fs.readFileSync(file, "utf8"));
  };

  const dirs = (p: string) =>
    fs
      .readdirSync(p, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith("_") && !e.name.startsWith("."))
      .map((e) => e.name);

  function readPosts(repo: string, slug: string): Post[] {
    const dir = path.join(root, repo, slug);
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".md") && f !== "product.md" && !f.startsWith("_"))
      .sort(natural)
      .map((f) => ({ f, ...read(repo, slug, f) }))
      .filter(({ data }) => dev || !data.draft)
      .map(({ f, data, content }) => toPost(disk(dir), f.slice(0, -3), data, content));
  }

  function load(): Repo[] {
    if (!fs.existsSync(root)) return [];
    const repos = dirs(root)
      .filter((r) => fs.existsSync(path.join(root, r, "repo.md")))
      .map((slug) => ({ slug, ...read(slug, "repo.md") }))
      .sort((a, b) => Number(a.data.order ?? 99) - Number(b.data.order ?? 99));
    const all = repos.flatMap((r) =>
      dirs(path.join(root, r.slug))
        .filter((s) => fs.existsSync(path.join(root, r.slug, s, "product.md")))
        .map((s) => ({ s, file: read(r.slug, s, "product.md") }))
        .filter(({ file }) => dev || !file.data.draft)
        .map(({ s, file }) => ({
          date: text(file.data.date),
          product: toProduct(disk(path.join(root, r.slug, s)), r.slug, s, file, readPosts(r.slug, s)),
        })),
    );
    all.sort((x, y) => natural(x.date, y.date) || natural(x.product.slug, y.product.slug));
    // Один продукт може стояти в кількох репозиторіях. Назва неіснуючого репозиторію нічого не ламає.
    return repos.map((r) => ({
      slug: r.slug,
      title: text(r.data.title) || r.slug,
      products: all.filter(({ product }) => product.sections.includes(r.slug)).map(({ product }) => product),
    }));
  }

  let cache: Repo[] | undefined;
  const getRepos = (): Repo[] => (dev ? load() : (cache ??= load()));

  return {
    getRepos,

    findProduct(repoSlug: string, slug: string) {
      const repo = getRepos().find((r) => r.slug === repoSlug);
      // Лише своя папка: у продукту одна адреса, навіть якщо він показується в кількох репозиторіях.
      const product = repo?.products.find((p) => p.repo === repoSlug && p.slug === slug);
      return repo && product ? { repo, product } : null;
    },

    getRelated: (product: Product) => relatedOf(getRepos(), product),

    /**
     * Окрема сторінка з файлу в корені вмісту, наприклад content/index.md для головної.
     * Фото лежать поруч, у content/. Немає файлу: null.
     */
    getPage(name: string): { post: Post; data: Record<string, unknown> } | null {
      const file = path.join(root, `${name}.md`);
      if (!fs.existsSync(file)) return null;
      const { data, content } = read(`${name}.md`);
      return { post: toPost(disk(root), name, data, content), data };
    },

    /** Фото поза постами: посилання, «/файл» із public або шлях від content, наприклад games/rtanks/preview.png. */
    imageAt(ref: string): Block | undefined {
      if (!ref) return undefined;
      try {
        if (/^https?:/.test(ref)) return { type: "images", items: [{ src: ref, width: 0, height: 0, caption: "" }] };
        if (!IMAGE.test(ref)) throw new Error(`«${ref}» не є фото`);
        if (!ref.startsWith("/")) return { type: "images", items: [{ ...disk(root).image(ref), caption: "" }] };
        const file = path.join(publicDir, ref);
        if (!fs.existsSync(file)) throw new Error(`Не знайдено файл «public${ref}»`);
        return { type: "images", items: [{ src: base + ref, ...size(file), caption: "" }] };
      } catch (e) {
        if (!dev) throw e;
        return { type: "error", message: (e as Error).message };
      }
    },

    /** Логотип: перший файл public/logo.* або public/avatar.* */
    getAvatar(): string | null {
      const file = fs.existsSync(publicDir) && fs.readdirSync(publicDir).find((f) => /^(logo|avatar)\.(png|jpe?g|webp|avif|svg)$/i.test(f));
      return file ? `${base}/${file}` : null;
    },

    /** Шлях до файлу на диску за адресою з сайту: для картинок прев'ю, які малюються під час збірки. */
    fileOf(src: string): string {
      const rel = decodeURIComponent(src.split("?")[0]).slice(base.length);
      return rel.startsWith("/media/") ? path.join(root, rel.slice("/media/".length)) : path.join(publicDir, rel);
    },
  };
}

/** Копіює фото й відео з папки вмісту в public/media перед збіркою. */
export function syncMedia(root: string, publicDir: string) {
  const to = path.join(publicDir, "media");
  fs.rmSync(to, { recursive: true, force: true });
  if (!fs.existsSync(root)) return;
  fs.cpSync(root, to, { recursive: true, filter: (src) => fs.statSync(src).isDirectory() || MEDIA.test(src) });
}
