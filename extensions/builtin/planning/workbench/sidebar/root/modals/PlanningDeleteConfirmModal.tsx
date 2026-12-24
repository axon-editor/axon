/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import PlanningConfirmModal from "./PlanningConfirmModal";

interface Props {
    documentTitle: string;
    onCancel: () => void;
    onConfirm: () => void;
}

const PlanningDeleteConfirmModal = ({
    documentTitle,
    onCancel,
    onConfirm,
}: Props) => {
    return (
        <PlanningConfirmModal
            heading="Delete planning card?"
            description={`“${documentTitle}” will be permanently removed from this private workspace plan.`}
            confirmLabel="Delete card"
            onCancel={onCancel}
            onConfirm={onConfirm}
        />
    );
};

export default PlanningDeleteConfirmModal;
