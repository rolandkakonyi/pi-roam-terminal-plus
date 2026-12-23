import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { installCommands } from "./commands.ts";
import { listen } from "./links.ts";
import { NavigationBridge } from "./navigation.tsx";
import { links } from "./plugin.ts";
import { installSelection, SelectionBridge } from "./selection.tsx";
import "./links.css";
import "./commands.css";

function Bridge(props: ComposerButtonProps) {
	return (
		<>
			<SelectionBridge {...props} />
			<NavigationBridge {...props} />
		</>
	);
}

export default defineFacet((host, facet) => {
	composerPart(facet, { slot: "controls", part: links.id("bridge"), component: Bridge });
	contribute(host, links.id("page"), (self) => {
		for (const start of [listen, installSelection, installCommands]) {
			self.open(
				async () => start(),
				(stop) => stop(),
			);
		}
	});
});
