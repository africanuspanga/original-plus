import Image from "next/image";
import logo from "../../public/logo-mark.png";
import { SHOP_URL } from "@/lib/brand";

export function BrandBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex h-[72px] items-center justify-between gap-3">
      <a href={SHOP_URL} className="flex items-center gap-2.5">
        <Image src={logo} alt="" className="h-9 w-auto" loading="eager" />
        <span className="whitespace-nowrap text-[16px] font-semibold max-[349px]:sr-only">Original Plus</span>
      </a>
      {children}
    </header>
  );
}
