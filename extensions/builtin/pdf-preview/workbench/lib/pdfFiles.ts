/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// PDFs stay in the known-binary classification so Monaco prefetch and Git
// text diffs keep skipping them. The viewer intercepts the tab renderer just
// before BinaryFilePreview, which makes the same extension table drive both
// text-safety and preview routing without duplicating path parsing there.

export const getPdfFileName = (filePath: string) => {
    return filePath.split(/[\\/]/).filter(Boolean).pop() ?? filePath;
};

export const isPdfFile = (filePath: string) => {
    const fileName = getPdfFileName(filePath);
    const extensionIndex = fileName.lastIndexOf(".");
    if (extensionIndex <= 0 || extensionIndex === fileName.length - 1) {
        return false;
    }
    return fileName.slice(extensionIndex + 1).toLowerCase() === "pdf";
};
