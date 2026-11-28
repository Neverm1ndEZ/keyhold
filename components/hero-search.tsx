'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function HeroSearch({ cities }: { cities: string[] }) {
  const router = useRouter()
  const [kind, setKind] = useState('rent')
  const [city, setCity] = useState(cities[0] ?? '')
  const [q, setQ] = useState('')

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const params = new URLSearchParams({ kind })
        if (city) params.set('city', city)
        if (q.trim()) params.set('q', q.trim())
        router.push(`/listings?${params}`)
      }}
      className="flex flex-col gap-2 rounded-xl border bg-card p-2 shadow-sm sm:flex-row"
    >
      <Select value={kind} onValueChange={setKind}>
        <SelectTrigger className="sm:w-32" aria-label="Rent or buy">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="rent">Rent</SelectItem>
          <SelectItem value="sale">Buy</SelectItem>
        </SelectContent>
      </Select>

      <Select value={city} onValueChange={setCity}>
        <SelectTrigger className="sm:w-40" aria-label="City">
          <SelectValue placeholder="City" />
        </SelectTrigger>
        <SelectContent>
          {cities.map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Locality, e.g. Indiranagar"
        className="flex-1 border-0 shadow-none focus-visible:ring-0"
        aria-label="Locality or keyword"
      />

      <Button type="submit" className="sm:px-6">
        <Search className="size-4" />
        Search
      </Button>
    </form>
  )
}
