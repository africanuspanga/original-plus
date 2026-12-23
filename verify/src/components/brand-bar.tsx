import Image from "next/image";
import logo from "../../public/logo-mark.png";

export function BrandBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex h-16 items-center justify-between">
      <span className="flex items-center gap-2.5">
        <Image src={logo} alt="" className="h-8 w-auto" priority />
        <span className="text-[15px] font-semibold">Original Plus</span>
      </span>
      {children}
    </header>
  );
}
