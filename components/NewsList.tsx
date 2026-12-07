import { formatTimeAgo } from '@/lib/utils';

const NewsList = ({ articles }: { articles: MarketNewsArticle[] }) => {
    if (articles.length === 0) {
        return <div className="surface p-6 text-gray-500">No news available right now.</div>;
    }

    return (
        <ul className="surface divide-y divide-white/5">
            {articles.map((article) => (
                <li key={`${article.id}-${article.url}`}>
                    <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start justify-between gap-4 p-4 transition-colors hover:bg-white/[0.03]"
                    >
                        <div className="min-w-0">
                            <p className="text-xs text-gray-500">
                                {article.source} · {formatTimeAgo(article.datetime)}
                            </p>
                            <p className="mt-1 font-medium text-gray-100 line-clamp-2">{article.headline}</p>
                            {article.related && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {article.related.split(',').filter(Boolean).slice(0, 3).map((ticker) => (
                                        <span key={ticker} className="rounded bg-white/5 px-2 py-0.5 text-xs text-gray-400">
                                            {ticker}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                        {article.image && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={article.image} alt="" className="h-16 w-24 shrink-0 rounded-md object-cover" />
                        )}
                    </a>
                </li>
            ))}
        </ul>
    );
};

export default NewsList;
