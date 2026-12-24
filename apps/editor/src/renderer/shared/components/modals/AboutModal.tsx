/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import CommandModal from "./CommandModal";
import AboutContent from "../about/AboutContent";
import { type UpdateInfo } from "../../../../shared/core/updates";

interface AboutModalProps {
    updateInfo: UpdateInfo | null;
    onOpenUpdatePage: () => void;
    onClose: () => void;
}

export default function AboutModal({
    updateInfo,
    onOpenUpdatePage,
    onClose,
}: AboutModalProps) {
    return (
        <CommandModal
            title="about axon"
            onClose={onClose}
            width="w-[clamp(28.75rem,32vw,40rem)]"
        >
            <AboutContent
                updateInfo={updateInfo}
                onOpenUpdatePage={onOpenUpdatePage}
            />
        </CommandModal>
    );
}
