'use strict'

/**
 * Extra build configuration read by `@companion-module/tools` (`companion-module-build`).
 * Bundles the offline TSK cross-reference database directory (`data/`) into `pkg/data/`.
 */
module.exports = {
	extraFiles: ['data'],
}
