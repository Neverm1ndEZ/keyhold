import Image from 'next/image'
import Link from 'next/link'
import { KeyRound } from 'lucide-react'

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-5 py-8 sm:px-10">
        <Link href="/" className="inline-flex w-fit items-center gap-2 font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <KeyRound className="size-4" />
          </span>
          Keyhold
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </div>

      <div className="relative hidden lg:block">
        <Image
          src="https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1200&q=70"
          alt=""
          fill
          priority
          sizes="50vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        <blockquote className="absolute inset-x-0 bottom-0 p-10 text-white">
          <p className="max-w-md text-lg leading-relaxed font-medium">
            Every vacancy, lease, rent receipt and repair in one place — and a
            marketplace where only verified people can reach you.
          </p>
          <footer className="mt-3 text-sm text-white/70">
            Trusted by landlords across Bengaluru, Mumbai, Pune and Gurugram
          </footer>
        </blockquote>
      </div>
    </div>
  )
}
