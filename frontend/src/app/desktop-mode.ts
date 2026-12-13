// تطبيق الدسكتوب: السيرفر على نفس الجهاز، فالنظام دايماً "متصل" حتى لو ما في إنترنت.
// بدون هاد، المتصفح بيعتبر نفسه أوفلاين وبيحط كل الحفظ بالطابور.
const local = ['127.0.0.1', 'localhost'].includes(location.hostname)
if (local) {
  try {
    Object.defineProperty(Navigator.prototype, 'onLine', { get: () => true, configurable: true })
  } catch {
    /* ignore */
  }
}
// البرنامج كله على الجهاز، فما في داعي لـ Service Worker. وجوده بيخلّي نسخ قديمة من الواجهة تضل محفوظة بعد التحديث
if (local && 'serviceWorker' in navigator) {
  try {
    void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => void r.unregister()))
    navigator.serviceWorker.register = (() => new Promise(() => {})) as typeof navigator.serviceWorker.register
  } catch {
    /* ignore */
  }
}
export const isDesktop = local
