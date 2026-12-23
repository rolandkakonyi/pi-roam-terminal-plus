import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { listen } from "./links.ts";
import { links } from "./plugin.ts";
import "./links.css";

export default defineFacet((host) => {
	contribute(host, links.id("page"), (self) => {
		self.open(
			async () => listen(),
			(stop) => stop(),
		);
	});
});
