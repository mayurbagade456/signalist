'use client'

import {NAV_ITEMS} from "@/lib/constants";
import Link from "next/link";
import {usePathname} from "next/navigation";
import SearchCommand from "@/components/SearchCommand";
import {cn} from "@/lib/utils";

const NavItems = ({initialStocks}: { initialStocks: StockWithWatchlistStatus[]}) => {
    const pathname = usePathname()

    const isActive = (path: string) => {
        if (path === '/') return pathname === '/';

        return pathname.startsWith(path);
    }

    return (
        <ul className="flex flex-col sm:flex-row gap-1 p-1 font-medium sm:rounded-full sm:border sm:border-white/5 sm:bg-white/5">
            {NAV_ITEMS.map(({ href, label }) => {
                if(href === '/search') return (
                    <li key="search-trigger">
                        <SearchCommand
                            renderAs="text"
                            label="Search"
                            initialStocks={initialStocks}
                        />
                    </li>
                )

                return <li key={href}>
                    <Link href={href} className={cn(
                        'block rounded-full px-4 py-1.5 text-sm transition-colors hover:text-gray-100',
                        isActive(href) ? 'bg-white/10 text-gray-100' : 'text-gray-500'
                    )}>
                        {label}
                    </Link>
                </li>
            })}
        </ul>
    )
}
export default NavItems
