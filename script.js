const firebaseConfig = {
  apiKey: "AIzaSyBzthYnyx3fB-chKbfSvCXNzEZg1qVyZMo",
  authDomain: "chating-site-9f769.firebaseapp.com",
  projectId: "chating-site-9f769",
  storageBucket: "chating-site-9f769.firebasestorage.app",
  messagingSenderId: "949516365646",
  appId: "1:949516365646:web:999615293f5c6fc117781f",
  measurementId: "G-HQ2VES84BL"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let nickname = localStorage.getItem("nickname");
let userProfile = localStorage.getItem("userProfile") || "https://cdn.openai.com/chat-plugins/images/person-placeholder.png";
let currentRoom = null;
let typingTimeout = null;

window.onload = () => {
  if (Notification.permission !== "granted") {
    Notification.requestPermission();
  }

  if (nickname) {
    document.getElementById("nickname-section").classList.add("hidden");
    document.getElementById("room-selection").classList.remove("hidden");
    document.getElementById("search-room").addEventListener("input", loadRoomList);
    loadRoomList();

    const savedRoom = localStorage.getItem("currentRoom");
    const savedPassword = localStorage.getItem("roomPassword");
    if (savedRoom && savedPassword) {
      enterRoom(savedRoom, savedPassword);
    }
  }

  document.getElementById("message-input").addEventListener("keyup", function (e) {
    if (e.key === "Enter") sendMessage();
  });

  // 글자 수 카운터
  document.getElementById("message-input").addEventListener("input", function (e) {
    const charCounter = document.querySelector(".char-counter");
    const currentLength = e.target.value.length;
    charCounter.textContent = `${currentLength}/1000`;
    
    if (currentLength > 1000) {
      charCounter.style.color = "#ff4444";
    } else {
      charCounter.style.color = "#999";
    }
  });
};

function saveNickname() {
  const input = document.getElementById("nickname-input").value.trim();
  const profileInput = document.getElementById("profile-image-input").files[0];
  
  if (input) {
    nickname = input;
    localStorage.setItem("nickname", nickname);
    
    if (profileInput) {
      const reader = new FileReader();
      reader.onload = (e) => {
        userProfile = e.target.result;
        localStorage.setItem("userProfile", userProfile);
        document.getElementById("nickname-section").classList.add("hidden");
        document.getElementById("room-selection").classList.remove("hidden");
        document.getElementById("search-room").addEventListener("input", loadRoomList);
        loadRoomList();
      };
      reader.readAsDataURL(profileInput);
    } else {
      document.getElementById("nickname-section").classList.add("hidden");
      document.getElementById("room-selection").classList.remove("hidden");
      document.getElementById("search-room").addEventListener("input", loadRoomList);
      loadRoomList();
    }
  } else {
    alert("닉네임을 입력해주세요.");
  }
}

function showCreateRoomForm() {
  document.getElementById("room-selection").classList.add("hidden");
  document.getElementById("create-room-form").classList.remove("hidden");
}

function cancelCreateRoom() {
  document.getElementById("create-room-form").classList.add("hidden");
  document.getElementById("room-selection").classList.remove("hidden");
}

function createRoom() {
  const roomName = document.getElementById("new-room-name").value.trim();
  const password = document.getElementById("new-room-password").value.trim();
  const imageInput = document.getElementById("new-room-image").files[0];

  if (!roomName || !password) {
    alert("방 이름과 비밀번호를 입력해주세요.");
    return;
  }

  const saveRoomData = (imageUrl) => {
    db.ref(`roomPasswords/${roomName}`).set(password);
    db.ref(`rooms/${roomName}`).set({
      image: imageUrl,
      creator: nickname
    });
    cancelCreateRoom();
    loadRoomList();
  };

  if (imageInput) {
    const reader = new FileReader();
    reader.onload = (e) => saveRoomData(e.target.result);
    reader.readAsDataURL(imageInput);
  } else {
    saveRoomData("https://cdn.openai.com/chat-plugins/images/person-placeholder.png");
  }
}

function loadRoomList() {
  const container = document.getElementById("room-list-container");
  const sidebarContainer = document.getElementById("sidebar-room-list");
  
  if (container) container.innerHTML = "";
  if (sidebarContainer) sidebarContainer.innerHTML = "";

  const filter = document.getElementById("search-room") ? document.getElementById("search-room").value.toLowerCase() : "";

  db.ref("rooms").once("value").then(snapshot => {
    const rooms = snapshot.val();
    if (!rooms) return;

    Object.entries(rooms).forEach(([roomId, roomData]) => {
      if (!roomId.toLowerCase().includes(filter)) return;

      // 메인 채팅방 목록
      if (container) {
        const div = document.createElement("div");
        div.className = "room-item";
        div.onclick = (e) => {
          if (e.target.classList.contains("delete-button")) return;
          enterRoom(roomId);
        };

        const img = document.createElement("img");
        img.src = roomData.image || "https://cdn.openai.com/chat-plugins/images/person-placeholder.png";
        div.appendChild(img);

        const info = document.createElement("div");
        info.className = "room-info";
        const name = document.createElement("div");
        name.className = "room-name";
        name.innerText = roomId;
        info.appendChild(name);
        div.appendChild(info);

        if (roomData.creator === nickname) {
          const delBtn = document.createElement("button");
          delBtn.innerText = "🗑";
          delBtn.className = "delete-button";
          delBtn.onclick = (e) => {
            e.stopPropagation();
            deleteRoom(roomId);
          };
          div.appendChild(delBtn);
        }

        container.appendChild(div);
      }

      // 사이드바 채팅방 목록
      if (sidebarContainer) {
        const sidebarItem = document.createElement("div");
        sidebarItem.className = "sidebar-room-item";
        sidebarItem.onclick = () => enterRoom(roomId);

        const img = document.createElement("img");
        img.src = roomData.image || "https://cdn.openai.com/chat-plugins/images/person-placeholder.png";
        sidebarItem.appendChild(img);

        const name = document.createElement("div");
        name.className = "sidebar-room-name";
        name.innerText = roomId;
        sidebarItem.appendChild(name);

        sidebarContainer.appendChild(sidebarItem);
      }
    });
  });
}

function enterRoom(roomId, directPassword = null) {
  const inputPassword = directPassword ?? prompt(`'${roomId}' 비밀번호를 입력하세요:`);
  if (inputPassword === null) return;

  db.ref(`roomPasswords/${roomId}`).once("value").then(snapshot => {
    const correctPassword = snapshot.val();
    if (inputPassword !== correctPassword) {
      alert("비밀번호가 틀렸습니다!");
      return;
    }

    if (currentRoom) db.ref(`rooms/${currentRoom}/messages`).off();

    currentRoom = roomId;
    localStorage.setItem("currentRoom", roomId);
    localStorage.setItem("roomPassword", inputPassword);

    db.ref(`rooms/${roomId}/activeUsers/${nickname}`).onDisconnect().remove();
    db.ref(`rooms/${roomId}/activeUsers/${nickname}`).set(true);

    document.getElementById("room-selection").classList.add("hidden");
    document.getElementById("chat-section").classList.remove("hidden");
    document.getElementById("chat-room-title").innerText = roomId;
    
    // 채팅방 데이터 가져오기
    db.ref(`rooms/${roomId}`).once("value").then(roomSnapshot => {
      const roomData = roomSnapshot.val();
      if (roomData && roomData.image) {
        document.getElementById("chat-room-profile").src = roomData.image;
      } else {
        document.getElementById("chat-room-profile").src = "https://cdn.openai.com/chat-plugins/images/person-placeholder.png";
      }
    });
    
    // 사이드바에서 현재 채팅방 하이라이트
    const sidebarItems = document.querySelectorAll(".sidebar-room-item");
    sidebarItems.forEach(item => {
      item.classList.remove("active");
      if (item.querySelector(".sidebar-room-name").innerText === roomId) {
        item.classList.add("active");
      }
    });

    db.ref(`rooms/${roomId}/messages`).push().set({
      nickname: "시스템",
      userProfile: "https://cdn-icons-png.flaticon.com/512/1828/1828843.png", // 시스템 아이콘
      text: `${nickname}님이 입장했습니다.`,
      timestamp: Date.now()
    });

    listenForMessages();
    setupTypingStatus();
    updateActiveUsers();
  });
}

function updateActiveUsers() {
  db.ref(`rooms/${currentRoom}/activeUsers`).on("value", snapshot => {
    const users = snapshot.val();
    const names = users ? Object.keys(users).filter(name => name !== nickname) : [];
    document.getElementById("active-users").innerText =
      names.length > 0 ? `접속 중: ${names.join(", ")}` : "접속 중인 다른 사용자가 없습니다.";
  });
}

function sendMessage() {
  const text = document.getElementById("message-input").value.trim();
  const file = document.getElementById("file-input").files[0];
  
  if (!text && !file) return;
  
  // 글자 수 제한 체크
  if (text.length > 1000) {
    alert("메시지는 1000자를 초과할 수 없습니다.");
    return;
  }

  const messageRef = db.ref(`rooms/${currentRoom}/messages`).push();
  const timestamp = Date.now();

  if (file) {
    const reader = new FileReader();
    reader.onload = function (e) {
      const fileData = e.target.result;
      const mediaType = file.type.startsWith("image/") ? "image" : "video";
      messageRef.set({ nickname, userProfile, mediaType, fileData, timestamp });
    };
    reader.readAsDataURL(file);
  } else {
    messageRef.set({ nickname, userProfile, text, timestamp });
  }

  document.getElementById("message-input").value = "";
  document.getElementById("file-input").value = "";
  
  // 글자 수 카운터 리셋
  const charCounter = document.querySelector(".char-counter");
  if (charCounter) {
    charCounter.textContent = "0/1000";
    charCounter.style.color = "#999";
  }
  
  db.ref(`rooms/${currentRoom}/typing/${nickname}`).remove();
}

function listenForMessages() {
  const chatBox = document.getElementById("chat-box");
  chatBox.innerHTML = "";
  let lastDate = null;

  const messageRef = db.ref(`rooms/${currentRoom}/messages`);
  messageRef.off();

  messageRef.on("child_added", (snapshot) => {
    const msg = snapshot.val();
    if (!msg) return;

    // 날짜 구분선 추가
    const messageDate = new Date(msg.timestamp);
    const dateString = messageDate.toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    
    if (lastDate !== dateString) {
      const dateDivider = document.createElement("div");
      dateDivider.className = "date-divider";
      const span = document.createElement("span");
      span.innerText = dateString;
      dateDivider.appendChild(span);
      chatBox.appendChild(dateDivider);
      lastDate = dateString;
    }

    // 메시지 컨테이너 생성
    const messageContainer = document.createElement("div");
    messageContainer.className = "message-container";

    const div = document.createElement("div");
    const isSystem = msg.nickname === "시스템";
    const isOwn = msg.nickname === nickname;
    div.className = `message ${isSystem ? 'system' : (isOwn ? 'own' : 'other')}`;

    // 프로필 사진 (시스템 메시지가 아닌 경우만)
    if (!isSystem) {
      const profileImg = document.createElement("img");
      profileImg.className = "message-profile";
      profileImg.src = isOwn ? userProfile : (msg.userProfile || "https://cdn.openai.com/chat-plugins/images/person-placeholder.png");
      div.appendChild(profileImg);
    }

    // 메시지 내용 컨테이너
    const messageContent = document.createElement("div");
    messageContent.className = "message-content";

    // 이름 표시 (상대방 메시지만, 시스템 메시지 제외)
    if (msg.nickname !== nickname && !isSystem) {
      const name = document.createElement("div");
      name.className = "name";
      name.innerText = msg.nickname;
      messageContent.appendChild(name);
    }

    // 메시지 말풍선
    const messageBubble = document.createElement("div");
    messageBubble.className = "message-bubble";

    if (msg.deleted) {
      const text = document.createElement("div");
      text.innerText = "🚫 삭제된 메시지입니다.";
      text.style.fontStyle = "italic";
      text.style.color = msg.nickname === nickname ? "rgba(255, 255, 255, 0.7)" : "#888";
      messageBubble.appendChild(text);
    } else {
      if (msg.text) {
        const text = document.createElement("div");
        text.innerText = msg.text;
        messageBubble.appendChild(text);
      }

      if (msg.fileData && msg.mediaType) {
        const media = document.createElement(msg.mediaType === "image" ? "img" : "video");
        media.src = msg.fileData;
        media.controls = true;
        media.style.maxWidth = "200px";
        media.style.borderRadius = "12px";
        messageBubble.appendChild(media);
      }

      // 시간 표시
      const timeDiv = document.createElement("div");
      timeDiv.className = "message-time";
      timeDiv.innerText = messageDate.toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
      messageBubble.appendChild(timeDiv);

      // 내 메시지인 경우 편집/삭제 버튼 (시스템 메시지 제외)
      if (msg.nickname === nickname && !isSystem) {
        const buttonContainer = document.createElement("div");
        buttonContainer.style.display = "flex";
        buttonContainer.style.gap = "4px";
        buttonContainer.style.marginTop = "4px";

        const editBtn = document.createElement("button");
        editBtn.innerText = "✎";
        editBtn.className = "icon-button";
        editBtn.style.fontSize = "12px";
        editBtn.style.padding = "4px 8px";
        editBtn.onclick = () => {
          const newText = prompt("수정할 메시지를 입력하세요", msg.text);
          if (newText !== null && newText.trim() !== "") {
            snapshot.ref.update({ text: newText.trim() });
          }
        };

        const deleteBtn = document.createElement("button");
        deleteBtn.innerText = "🗑";
        deleteBtn.className = "icon-button";
        deleteBtn.style.fontSize = "12px";
        deleteBtn.style.padding = "4px 8px";
        deleteBtn.onclick = () => {
          if (confirm("정말 이 메시지를 삭제하시겠습니까?")) {
            snapshot.ref.update({ deleted: true, text: "삭제된 메시지입니다." });
          }
        };

        buttonContainer.appendChild(editBtn);
        buttonContainer.appendChild(deleteBtn);
        messageBubble.appendChild(buttonContainer);
      }

      const readList = document.createElement("div");
      readList.className = "read-receipts";
      readList.style.fontSize = "10px";
      readList.style.color = "rgba(255, 255, 255, 0.6)";
      readList.style.marginTop = "4px";
      db.ref(`rooms/${currentRoom}/readReceipts`).once("value").then(rSnap => {
        const receipts = rSnap.val();
        if (!receipts) return;
        const readers = Object.entries(receipts)
          .filter(([_, val]) => val === snapshot.key)
          .map(([name]) => name)
          .filter(name => name !== nickname);
        if (readers.length > 0) {
          readList.innerText = `✅ ${readers.join(", ")} 확인`;
          messageBubble.appendChild(readList);
        }
      });
    }

    // 메시지 내용을 컨테이너에 추가
    messageContent.appendChild(messageBubble);
    div.appendChild(messageContent);
    messageContainer.appendChild(div);
    chatBox.appendChild(messageContainer);
    chatBox.scrollTop = chatBox.scrollHeight;
    
    db.ref(`rooms/${currentRoom}/readReceipts/${nickname}`).set(snapshot.key);
  });
}

function setupTypingStatus() {
  const input = document.getElementById("message-input");
  input.addEventListener("input", () => {
    db.ref(`rooms/${currentRoom}/typing/${nickname}`).set(true);
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      db.ref(`rooms/${currentRoom}/typing/${nickname}`).remove();
    }, 2000);
  });

  db.ref(`rooms/${currentRoom}/typing`).on("value", (snapshot) => {
    const typingUsers = snapshot.val();
    const others = typingUsers ? Object.keys(typingUsers).filter(name => name !== nickname) : [];
    document.getElementById("typing-indicator").innerText =
      others.length > 0 ? `${others.join(", ")}님이 입력 중...` : "";
  });
}

function exitRoom() {
  if (currentRoom) {
    db.ref(`rooms/${currentRoom}/messages`).off();
    db.ref(`rooms/${currentRoom}/typing/${nickname}`).remove();
    db.ref(`rooms/${currentRoom}/activeUsers/${nickname}`).remove();
    db.ref(`rooms/${currentRoom}/activeUsers`).off();
  }
  currentRoom = null;
  localStorage.removeItem("currentRoom");
  localStorage.removeItem("roomPassword");

  document.getElementById("chat-section").classList.add("hidden");
  document.getElementById("room-selection").classList.remove("hidden");
  document.getElementById("chat-box").innerHTML = "";
  document.getElementById("typing-indicator").innerText = "";
  document.getElementById("active-users").innerText = "";
}

function clearRoom() {
  if (confirm("정말 이 채팅방의 모든 메시지를 삭제할까요?")) {
    db.ref(`rooms/${currentRoom}/messages`).remove().then(() => {
      document.getElementById("chat-box").innerHTML = "";
      alert("채팅방이 초기화되었습니다.");
    });
  }
}

function deleteRoom(roomId) {
  db.ref(`rooms/${roomId}`).once("value").then(snapshot => {
    const roomData = snapshot.val();
    if (roomData.creator !== nickname) {
      alert("이 방을 삭제할 권한이 없습니다.");
      return;
    }

    const confirmDelete = confirm(`'${roomId}' 방을 삭제하시겠습니까? 모든 메시지와 설정이 삭제됩니다.`);
    if (!confirmDelete) return;

    db.ref(`rooms/${roomId}`).remove();
    db.ref(`roomPasswords/${roomId}`).remove().then(() => {
      alert("방이 삭제되었습니다.");
      loadRoomList();
    });
  });
}

function triggerFileInput() {
  document.getElementById("file-input").click();
}