import { createWidget, widget, sport_data, edit_widget_group_type } from '@zos/ui'
import { L } from 'zosLoader:./index.[pf].layout.js'

// Dane liczy systemowy Trening, więc lecą dalej także po wyjściu na tarczę.
// Podpisy pod liczbami wstawia system, w języku zegarka.
function field(id, type, box) {
  createWidget(widget.SPORT_DATA, {
    edit_id: id,
    category: edit_widget_group_type.SPORTS,
    default_type: type,
    optional_types: [type],
    count: 1,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.num + box.label,
    rect_visible: false,
    line_color: 0x000000,
    text_size: box.size,
    text_color: 0xffffff,
    text_x: 0,
    text_y: 0,
    text_w: box.w,
    text_h: box.num,
    sub_text_visible: true,
    sub_text_size: box.labelSize,
    sub_text_color: 0x999999,
    sub_text_x: 0,
    sub_text_y: box.num,
    sub_text_w: box.w,
    sub_text_h: box.label,
  })
}

DataWidget({
  build() {
    createWidget(widget.FILL_RECT, { ...L.screen, color: 0x000000 })
    field(1, sport_data.SPEED, L.speed)
    field(2, sport_data.SPEED_MAX, L.max)
    field(3, sport_data.DURATION_NET, L.time)
    field(4, sport_data.DISTANCE_TOTAL, L.distance)
  },
})
