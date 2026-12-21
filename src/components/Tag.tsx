// ป้ายแสดงหมายเลข Scope

export function Tag({ s }: { s: number }) {
  return <span className={'tag s' + s}>Scope {s}</span>
}
