// หน้าต่างป๊อปอัปสำหรับแก้ไขและดูรายละเอียด
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (d.showModal) d.showModal()
    else d.open = true
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
      d.close?.()
    }
  }, [])
  return (
    <dialog ref={ref} aria-labelledby="dtitle" onCancel={close}>
      <div className="modalHead">
        <h2 id="dtitle">{title}</h2>
        <button className="icon" aria-label="ปิด" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
