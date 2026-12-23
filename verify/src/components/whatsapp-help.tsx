import Image from "next/image";
import icon from "../../public/whatsapp.png";
import { SUPPORT, whatsappLink } from "@/lib/brand";

/** Both support numbers. Each opens WhatsApp with the first message already written. */
export function WhatsAppHelp({ title, message, className = "" }: { title: string; message: string; className?: string }) {
  return (
    <section className={className}>
      <h2 className="text-[15px] font-medium">{title}</h2>
      <div className="mt-3 grid grid-cols-1 gap-3 min-[350px]:grid-cols-2">
        {SUPPORT.map(({ phone, whatsapp }) => (
          <a key={whatsapp} href={whatsappLink(whatsapp, message)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${phone}`}
            className="num flex h-14 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-black/15 text-[15px] font-medium transition-colors hover:bg-raised sm:gap-2.5">
            <Image src={icon} alt="" className="size-6 sm:size-7" /> {phone}
          </a>
        ))}
      </div>
    </section>
  );
}
