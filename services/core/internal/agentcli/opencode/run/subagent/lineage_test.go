// Copyright (c) 2026 GordenArcher and Axon Editor Group. All rights reserved.
// Licensed under the MIT License. See LICENSE in the project root for license information.

package subagent

import "testing"

func TestRegistryFollowsNestedParents(t *testing.T) {
	registry := New()
	registry.Register("child-1", "root")
	registry.Register("grandchild-1", "child-1")

	if !registry.IsDescendant("child-1", "root") {
		t.Fatal("direct child was not recognized")
	}
	if !registry.IsDescendant("grandchild-1", "root") {
		t.Fatal("nested child was not recognized")
	}
	if registry.IsDescendant("other-child", "root") {
		t.Fatal("unrelated session was treated as a descendant")
	}
	if registry.IsDescendant("root", "root") {
		t.Fatal("root session was treated as its own descendant")
	}
}

func TestRegistryStopsOnCycles(t *testing.T) {
	registry := New()
	registry.Register("a", "b")
	registry.Register("b", "a")

	if registry.IsDescendant("a", "root") {
		t.Fatal("cyclic session reached an unrelated root")
	}
}
