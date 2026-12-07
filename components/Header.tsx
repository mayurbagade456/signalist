import Link from "next/link";
import Image from "next/image";
import NavItems from "@/components/NavItems";
import {searchStocks} from "@/lib/actions/finnhub.actions";

const Header = async () => {
    const initialStocks = await searchStocks();

    return (
        <header className="sticky top-0 header">
            <div className="container header-wrapper">
                <Link href="/" className="flex items-center">
                    <Image src="/assets/icons/logo.svg" alt="Signalist logo" width={140} height={32} priority style={{ width: 'auto', height: '2rem' }} className="cursor-pointer" />
                </Link>
                <nav className="scrollbar-hide ml-3 min-w-0 overflow-x-auto">
                    <NavItems initialStocks={initialStocks} />
                </nav>
            </div>
        </header>
    )
}
export default Header
