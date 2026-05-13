// Structured room inventory for makeover planning (text description in MVP).

class RoomItem {
  label string
  category string
}

class RoomItemList {
  items RoomItem[]
}

function ExtractRoomItems(roomDescription: string) -> RoomItemList {
  client CustomHaiku
  prompt #"
    From this room description, list distinct movable or notable items a designer might change or replace.

    Room description:
    {{ roomDescription }}

    {{ ctx.output_format }}
  "#
}
