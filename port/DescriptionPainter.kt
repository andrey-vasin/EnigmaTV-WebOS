package ru.e2tv

internal class DescriptionPainter(private val view: View) {
    fun now() = (js("performance.now()") as Double).toLong()
    fun beginFrame() { TV.stopText() }

    fun draw(c: Canvas, r: Rect, layout: StaticLayout, motion: DescriptionScroll.Motion, now: Long, pinned: Int) {
        val offset = motion.offset(now)
        val height = r.height() - pinned
        val delay = motion.nextDelay(now, offset)
        c.save()
        c.translate(r.left.toFloat(), r.top.toFloat())
        c.clipRect(0, 0, r.width(), r.height())
        if (pinned > 0) layout.draw(c, 0, pinned)
        c.translate(0f, pinned.toFloat())
        c.clipRect(0, 0, r.width(), height)
        if (offset == 0 || delay == 0L) {
            // No layer allocation while browsing channels, waiting or at rest.
            layout.draw(c, pinned + offset, height)
            if (delay > 0) TV.deferText(delay.toDouble()) { if (TV.fast != true) view.invalidate() }
        } else {
            c.animateText(r.width(), height) {
                val time = this.now()
                val position = motion.offset(time)
                layout.draw(c, pinned + position, height)
                motion.nextDelay(time, position).toDouble()
            }
        }
        c.restore()
    }
}
