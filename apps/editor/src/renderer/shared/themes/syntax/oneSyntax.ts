/*---------------------------------------------------------------------------------------------
 *  Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { type ExtensionThemeSyntaxStyle } from "../../../../shared/extensions/extensions";

export const oneSyntaxByThemeId = {
    "one-dark": {
        attribute: {
            color: "#74ade8ff",
        },
        boolean: {
            color: "#bf956aff",
        },
        comment: {
            color: "#5d636fff",
        },
        "comment.doc": {
            color: "#878e98ff",
        },
        constant: {
            color: "#dfc184ff",
        },
        constructor: {
            color: "#73ade9ff",
        },
        embedded: {
            color: "#dce0e5ff",
        },
        emphasis: {
            color: "#74ade8ff",
        },
        "emphasis.strong": {
            color: "#bf956aff",
            fontWeight: 700,
        },
        enum: {
            color: "#6eb4bfff",
        },
        function: {
            color: "#73ade9ff",
        },
        hint: {
            color: "#788ca6ff",
        },
        keyword: {
            color: "#b477cfff",
        },
        label: {
            color: "#74ade8ff",
        },
        link_text: {
            color: "#73ade9ff",
            fontStyle: "italic",
        },
        link_uri: {
            color: "#6eb4bfff",
        },
        namespace: {
            color: "#dce0e5ff",
        },
        number: {
            color: "#bf956aff",
        },
        operator: {
            color: "#6eb4bfff",
        },
        predictive: {
            color: "#5a6a87ff",
            fontStyle: "italic",
        },
        preproc: {
            color: "#b477cfff",
        },
        primary: {
            color: "#acb2beff",
        },
        property: {
            color: "#d07277ff",
        },
        punctuation: {
            color: "#acb2beff",
        },
        "punctuation.bracket": {
            color: "#b2b9c6ff",
        },
        "punctuation.delimiter": {
            color: "#b2b9c6ff",
        },
        "punctuation.list_marker": {
            color: "#d07277ff",
        },
        "punctuation.markup": {
            color: "#d07277ff",
        },
        "punctuation.special": {
            color: "#b1574bff",
        },
        selector: {
            color: "#dfc184ff",
        },
        "selector.pseudo": {
            color: "#74ade8ff",
        },
        string: {
            color: "#a1c181ff",
        },
        "string.escape": {
            color: "#878e98ff",
        },
        "string.regex": {
            color: "#bf956aff",
        },
        "string.special": {
            color: "#bf956aff",
        },
        "string.special.symbol": {
            color: "#bf956aff",
        },
        tag: {
            color: "#74ade8ff",
        },
        "text.literal": {
            color: "#a1c181ff",
        },
        title: {
            color: "#d07277ff",
            fontWeight: 400,
        },
        type: {
            color: "#6eb4bfff",
        },
        variable: {
            color: "#acb2beff",
        },
        "variable.special": {
            color: "#bf956aff",
        },
        variant: {
            color: "#73ade9ff",
        },
        "diff.plus": {
            color: "#98c379ff",
        },
        "diff.minus": {
            color: "#e06c75ff",
        },
    },
    "one-light": {
        attribute: {
            color: "#5c78e2ff",
        },
        boolean: {
            color: "#ad6e25ff",
        },
        comment: {
            color: "#a2a3a7ff",
        },
        "comment.doc": {
            color: "#7c7e86ff",
        },
        constant: {
            color: "#c18401ff",
        },
        constructor: {
            color: "#5c78e2ff",
        },
        embedded: {
            color: "#242529ff",
        },
        emphasis: {
            color: "#5c78e2ff",
        },
        "emphasis.strong": {
            color: "#ad6e25ff",
            fontWeight: 700,
        },
        enum: {
            color: "#3882b7ff",
        },
        function: {
            color: "#5b79e3ff",
        },
        hint: {
            color: "#7274a7ff",
        },
        keyword: {
            color: "#a449abff",
        },
        label: {
            color: "#5c78e2ff",
        },
        link_text: {
            color: "#5b79e3ff",
            fontStyle: "italic",
        },
        link_uri: {
            color: "#3882b7ff",
        },
        namespace: {
            color: "#242529ff",
        },
        number: {
            color: "#ad6e25ff",
        },
        operator: {
            color: "#3882b7ff",
        },
        predictive: {
            color: "#9b9ec6ff",
            fontStyle: "italic",
        },
        preproc: {
            color: "#a449abff",
        },
        primary: {
            color: "#242529ff",
        },
        property: {
            color: "#d3604fff",
        },
        punctuation: {
            color: "#242529ff",
        },
        "punctuation.bracket": {
            color: "#4d4f52ff",
        },
        "punctuation.delimiter": {
            color: "#4d4f52ff",
        },
        "punctuation.list_marker": {
            color: "#d3604fff",
        },
        "punctuation.markup": {
            color: "#d3604fff",
        },
        "punctuation.special": {
            color: "#b92b46ff",
        },
        selector: {
            color: "#669f59ff",
        },
        "selector.pseudo": {
            color: "#5c78e2ff",
        },
        string: {
            color: "#649f57ff",
        },
        "string.escape": {
            color: "#7c7e86ff",
        },
        "string.regex": {
            color: "#ad6e26ff",
        },
        "string.special": {
            color: "#ad6e26ff",
        },
        "string.special.symbol": {
            color: "#ad6e26ff",
        },
        tag: {
            color: "#5c78e2ff",
        },
        "text.literal": {
            color: "#649f57ff",
        },
        title: {
            color: "#d3604fff",
            fontWeight: 400,
        },
        type: {
            color: "#3882b7ff",
        },
        variable: {
            color: "#242529ff",
        },
        "variable.special": {
            color: "#ad6e25ff",
        },
        variant: {
            color: "#5b79e3ff",
        },
        "diff.plus": {
            color: "#50a14fff",
        },
        "diff.minus": {
            color: "#e45649ff",
        },
    },
} satisfies Record<string, Record<string, ExtensionThemeSyntaxStyle>>;
