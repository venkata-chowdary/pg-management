const bubbleClass = "max-w-[92%] rounded-xl rounded-tl-sm bg-card px-3 py-2 shadow-sm";
const timeClass = "block text-right text-[10px] text-muted-foreground";

export function TenantChat() {
  return (
    <div className="flex h-full flex-col bg-[#efe7dd] text-[11.5px] leading-4 text-foreground max-sm:[zoom:0.56] sm:[zoom:0.88]">
      <div className="flex items-center gap-2 bg-card px-3 pt-6 pb-2">
        <span className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">PB</span>
        <span className="flex flex-col">
          <span className="text-[13px] font-bold">PG Buddy</span>
          <span className="text-[10px] text-muted-foreground">business account</span>
        </span>
      </div>
      <div className="flex flex-1 flex-col justify-end gap-2 overflow-hidden p-2.5">
        <div className={bubbleClass}>
          <p className="font-bold">Sunrise Boys PG</p>
          <p className="mt-1.5">Hi Yaswanth, a gentle reminder: your rent of ₹16,000 is due tomorrow (11 Dec 2026).</p>
          <p className="mt-1.5">Once paid, please send a screenshot of the payment here.</p>
          <span className={timeClass}>9:00 am</span>
        </div>
        <div className="w-36 self-end rounded-xl rounded-tr-sm bg-[#d9fdd3] p-1.5 shadow-sm">
          <div className="rounded-lg bg-card py-2.5 text-center">
            <span className="mx-auto mb-1 flex size-8 items-center justify-center rounded-full bg-status-paid text-base text-primary-foreground">✓</span>
            <span className="block text-base font-bold">₹16,000</span>
            <span className="text-[10px] text-muted-foreground">Payment successful</span>
          </div>
          <span className={timeClass}>9:14 am</span>
        </div>
        <div className={bubbleClass}>
          <p className="font-bold">Sunrise Boys PG</p>
          <p className="mt-1.5">Thank you Yaswanth, your payment of ₹16,000 is confirmed.</p>
          <span className={timeClass}>9:16 am</span>
        </div>
      </div>
    </div>
  );
}
