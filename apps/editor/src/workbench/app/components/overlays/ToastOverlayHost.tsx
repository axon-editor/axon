/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { useToastApiHost } from "../../../contrib/toasts/api/host/useToastApiHost";
import ToastViewport from "../../../contrib/toasts/components/viewport/ToastViewport";

const ToastOverlayHost = () => {
    useToastApiHost();
    return <ToastViewport />;
};

export default ToastOverlayHost;
