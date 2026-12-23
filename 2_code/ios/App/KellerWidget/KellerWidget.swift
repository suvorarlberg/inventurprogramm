import SwiftUI
import WidgetKit

@main
struct KellerWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "KellerWidget", provider: OverviewProvider()) { entry in
            KellerWidgetEntryView(overview: entry.overview)
                .containerBackground(KellerWidgetView.background, for: .widget)
        }
        .configurationDisplayName("Keller")
        .description("Was knapp und was verliehen ist.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

private struct KellerWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family
    let overview: Overview?

    var body: some View {
        switch family {
        case .systemSmall:
            KellerWidgetView(overview: overview, size: .small)
                .widgetURL(URL(string: "inventurprogramm://shopping"))
        case .systemLarge:
            KellerWidgetView(overview: overview, size: .large)
        default:
            KellerWidgetView(overview: overview, size: .medium)
        }
    }
}

struct OverviewEntry: TimelineEntry {
    let date: Date
    let overview: Overview?
}

/// Die App meldet sich bei jeder Änderung selbst, das Widget muss nichts abfragen
struct OverviewProvider: TimelineProvider {
    func placeholder(in context: Context) -> OverviewEntry {
        OverviewEntry(date: .now, overview: .example)
    }

    func getSnapshot(in context: Context, completion: @escaping (OverviewEntry) -> Void) {
        completion(OverviewEntry(date: .now, overview: context.isPreview ? .example : OverviewStore.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<OverviewEntry>) -> Void) {
        completion(Timeline(entries: [OverviewEntry(date: .now, overview: OverviewStore.load())], policy: .never))
    }
}
