dseg segment
    ; During Password Prompts
    passwordprompt db "Enter Password: $"
    correctpass db "Password Accepted! $"
    wrongpass db "Password Denied! $"
    actualpass db 8 dup(?) ; Hold the correct password here
    passentered db 8 dup(?) ; Store the entered password here
    
    ; During Main Menu
    college db "CITY COLLEGE OF ANGELES $"
    icslis db "INSTITUTE OF COMPUTING STUDIES AND LIBRARY INFORMATION SCIENCE $"
    bscs db "BACHELOR OF SCIENCE IN COMPUTER SCIENCE $"
    finalreq db "FINAL REQUIREMENTS IN ASSEMBLY LANGUAGE $"
    name1 db "Cabrera, Ron Vincent C. $"
    section db "C302 $"
    
    ; During Main Menu: Choosing a program
    mainmenu db "Main Menu $"
    opt1 db "[1] Input a Character, Consonant or Vowel? $"
    opt2 db "[2] Convert upper to lowercase - vice versa $"
    opt3 db "[3] Information Data $"
    opt4 db "[4] Reverse String $"
    opt5 db "[5] Showcase Flags $"
    opt6 db "[6] Alphabet Showcase $"
    opt7 db "[7] Triangles with Asterisks$"
    opt8 db "[8] Input 20 Characters with Space $"
    opt9 db "[9] Colorful Shapes$"
    opt10 db "[a] Guess Random Number between 0-9$" 
    optclose db "[x] Close the program $"
    
    ; First Option: Consonant or Vowel?
    firstname db "Consonant or Vowel? $"
    alph db "Enter any letter: $"
    conson db "That is a consonant! $"
    vowel db "That is a vowel! $"
    notaletter db "That is not a letter! $"
    
    ; Second Option: Covert to uppercase - vice versa
    secondname db "Convert upper to lowercase and vice versa $"
    secondinputstorage db 70 dup(?)
    
    ; Third Option: Information Data
    thirdname db "Information Data $"
    nameinput db "Enter your name: $"
    ageinput db "Enter your age: $"
    courseinput db "Enter your course: $"
    addressinput db "Enter your address: $"
    helloname db "Hello, $"
    helloage db "You are $"
    helloage2 db "years old. $"
    hellocourse db "You are studying $"
    helloaddress db "You live in $"
    
    thirdnameinp db 50 dup(?),'$' ;Name Holder
    thirdageinp db 4 dup(?),'$' ; Age Holder
    thirdcourseinp db 12 dup(?),'$' ; Course Holder
    thirdaddressinp db 50 dup(?),'$' ; Address Holder
    
    ; Fourth Option: String Reversal
    fourthname db "Reverse String $"
    fourthinputstorage db 70 dup(?)
    
    ; Fifth Option: Display a flag
    fifthname db "Display Flags $"
    flagopt1 db "[1] Armenia $"
    flagopt2 db "[2] Botswana $"
    flagopt3 db "[3] Colombia $"
    flagopt4 db "[4] Denmark $"
    flagopt5 db "[5] Finland $"
    flagopt6 db "[6] Gambia $"
    flagopt7 db "[7] Greece $"
    flagopt8 db "[8] Mauritius $"
    flagopt9 db "[9] Norway $"
    
    ; Sixth Option: Alphabet Showcase
    sixthname db "Alphabet Showcase $"
    alphaopt1 db "[1] DIsplay Aa - Zz $"
    alphaopt2 db "[2] Display Zz - Aa $"
    alphaopt3 db "[3] Boomerang $"
    alphaanylower db "Enter any letter (lowercase): $"
    
    ; Seventh Option: Triangles with Asterisks
    seventhname db "Triangles with Asterisks $"
    triangleopt1 db "[1] Upright Triangle $"
    triangleopt2 db "[2] Inverted Triangle $"
    
    ; Eighth Option: Input Characters
    eighthname db "Input 20 Characters with Space $"
    inptwenty db "Input 20 Characters: $"
    
    ; Ninth Option: Colorful Shapes
    ninthname db "Colorful Shapes $"
    coloropt1 db "[1] Blue $"
    coloropt2 db "[2] Green $"
    coloropt3 db "[3] Cyan $"
    coloropt4 db "[4] Red $"
    coloropt5 db "[5] Magenta $"
    coloropt6 db "[6] Brown $"
    coloropt7 db "[7] Light Gray $"
    coloropt8 db "[8] Dark Gray $"
    coloropt9 db "[9] Light Blue $"
    coloropt10 db "[a] Light Green $"
    coloropt11 db "[b] Light Cyan $"
    coloropt12 db "[c] Light Red $"
    coloropt13 db "[d] Light Magenta $"
    coloropt14 db "[e] Yellow $"   
    coloropt15 db "[f] White $"
    shapeopt1 db "[1] Circle $"
    shapeopt2 db "[2] Triangle $"
    shapeopt3 db "[3] Square $"
    shapeopt4 db "[4] Oval $"
    shapeopt5 db "[5] Rhombus $"
    
    ; Tenth Option: Random Number
    tenthname db "Guess Random Number between 0-9 $"
    guessing db "Enter your guess (0-9): $"
    incorrectguess db "Incorrect guess! Try again! $"
    correctguess db "Correct guess! Congratulations! $"
    randomnumber db 1, ?
     
    ; Utility Prompts
    entermessage db "Press enter to submit $"
    output db "Output: $"
    stringinp db "Enter a String: $"
    anykey db "Press any key to continue... $"
    choice db "Enter your choice: $"
    tryagainmsg db "Would you like to try again? [y/n]: $"
    optmainmenu db "[x] Back to Main Menu $"
    optnumber db "Enter a number (1-9): $"
    
dseg ends

cseg segment
    assume ds:dseg, cs:cseg
    
    main proc far
        
        mov ax,dseg
        mov ds,ax
        
        call setpass
        
        passentry:
            call cls
            mov dx,081bh
            call setrc
            lea dx,passwordprompt
            call display
            
            call passenter
            call passcompare
        
            cmp bl,1
            je invalidpass
            
            mov dx,0e1dh
            call setrc
            lea dx, correctpass
            call display
            call anykeyprompt
            
        coverpage:
            mov dx,011ch
            call setrc
            lea dx,college
            call display
    
            mov dx,0308h
            call setrc
            lea dx,icslis
            call display
    
            mov dx,0613h
            call setrc
            lea dx, bscs
            call display
    
            mov dx,0913h
            call setrc
            lea dx, finalreq
            call display
    
            mov dx,0c1ch
            call setrc
            lea dx,name1
            call display
    
            mov dx,1025h
            call setrc
    
            lea dx,section
            call display
            call anykeyprompt
 
        mainmenuscreen:
            call cls
            mov dx,0113h
            call setrc
            lea dx, finalreq
            call display
        
            mov dx,0322h
            call setrc
            lea dx, mainmenu
            call display
        
            mov dx,0713h
            call setrc
            lea dx,opt1
            call display
        
            mov dx,0813h
            call setrc
            lea dx,opt2
            call display
        
            mov dx,0913h
            call setrc
            lea dx,opt3
            call display
        
            mov dx,0a13h
            call setrc
            lea dx,opt4
            call display
        
            mov dx,0b13h
            call setrc
            lea dx,opt5
            call display
        
            mov dx,0c13h
            call setrc
            lea dx,opt6
            call display
        
            mov dx,0d13h
            call setrc
            lea dx,opt7
            call display
        
            mov dx,0e13h
            call setrc
            lea dx,opt8
            call display
        
            mov dx,0f13h
            call setrc
            lea dx,opt9
            call display
        
            mov dx,1013h
            call setrc
            lea dx,opt10
            call display    
    
            mov dx,1113h
            call setrc
            lea dx,optclose
            call display
            
            getchoice:
                mov dx,1613h
                call setrc
                lea dx,choice
                call display
        
                call key
    
        first: 
            cmp al,'1'
            jne second
            call cls
            
            call firstoption
            
            mov bl,'1'
            jmp tryagain
        
        second:
            cmp al,'2'
            jne third
            call cls
            
            call secondoption
            mov bl,'2'
            jmp tryagain 
            
        third:
            cmp al,'3'
            jne fourth
            call cls
            
            call thirdoption
            
            mov bl,'3'
            jmp tryagain    
        
        fourth:
            cmp al,'4'
            jne fifth
            call cls
            
            call fourthoption
            mov bl,'4'
            jmp tryagain
            
        fifth:
            cmp al,'5'
            jne sixth
            call cls
            
            call fifthoption
            
            cmp al,'x'
            je mainmenuscreen
    
            mov bl,'5'
            jmp tryagain
        
        sixth:
            cmp al,'6'
            jne seventh
            call cls
            
            call sixthoption
            
            cmp al,'x'
            je mainmenuscreen
            
            mov bl,'6'
            jmp tryagain
     
        seventh:
            cmp al,'7'
            jne eighth
            call cls
            
            call seventhoption
            
            cmp al,'x'
            je mainmenuscreen
            
            mov bl, '7'
            jmp tryagain
     
        eighth:
            cmp al,'8'
            jne ninth
            call cls
            
            call eighthoption
            
            cmp al,'x'
            je mainmenuscreen
            
            mov bl,'8'
            jmp tryagain
            
        ninth:
            cmp al,'9'
            jne tenth
            call cls
            
            call ninthoption
            
            cmp al,'x'
            je mainmenuscreen
            
            mov bl,'9'
            jmp tryagain
        
        tenth:
            cmp al,'a'
            jne closeprogram
            call cls
            
            call tenthoption
            
            mov bl,'a'
            jmp tryagain
        
        closeprogram:
            cmp al,'x'
            jne getchoice
            jmp end
 
        invalidpass:
            mov dx,0e1dh
            call setrc
            lea dx,wrongpass
            call display
            
            mov bl,'t'
        
        tryagain:
            call tryagainprompt
            cmp al,'y'
            je tryagainyes
            cmp al,'n'
            je tryagainno
            
            jmp tryagain
            
            tryagainno:
                cmp bl,'t'
                je end
                jmp mainmenuscreen
            
            tryagainyes:
                cmp bl,'t'
                je passentry
            
                mov al,bl
                jmp first
        
        end:
            mov ah,4ch
            int 21h
            ret
          
    main endp
    
    setpass proc near
        mov si,0
        mov actualpass[si],'C'
        inc si
        mov actualpass[si],'O'
        inc si
        mov actualpass[si],'M'
        inc si
        mov actualpass[si],'P'
        inc si
        mov actualpass[si],'U'
        inc si
        mov actualpass[si],'T'
        inc si
        mov actualpass[si],'E'
        inc si
        mov actualpass[si],'R'
        ret   
    setpass endp
    
    passenter proc near
        xor si,si
        passwordinputs:
            call silkey
            mov passentered[si],al
            mov dl,04h
            call showchar
            inc si
            cmp si,8
            jne passwordinputs
        ret
    passenter endp
    
    passcompare proc near
        xor si,si
        passwordcomparison:
            mov bh,passentered[si]
            cmp actualpass[si],bh
            jne passwordmismatch
            
            cmp si,7
            je comparisonfinished
            
            inc si
            jmp passwordcomparison
            
        passwordmismatch:
            mov bl,1
        comparisonfinished:
            xor bh,bh
            ret
    passcompare endp

    key proc near
        mov ah,01h
        int 21h
        ret
    key endp
    
    silkey proc near
        mov ah,07h
        int 21h
        ret
    silkey endp
                      
    cls proc near
        mov ah, 06h
        mov al, 00h
        mov bh, 07h
        mov cx, 0000h
        mov dx, 184Fh
        int 10h
        call resetcursor
        ret
    cls endp
    
    resetcursor proc near
        xor bh,bh
        xor dx,dx
        call setrc
        ret
    resetcursor endp
    
    setrc proc near
        mov ah,02h
        int 10h
        ret
    setrc endp
    
    display proc near
        mov ah,09h
        int 21h
        ret
    display endp
    
    showchar proc near
        mov ah,02h
        int 21h
        ret
    showchar endp
    
    anykeyprompt proc near
        mov dx,1419h
        call setrc
        lea dx,anykey
        call display
        call silkey
        call cls     
        ret
    anykeyprompt endp
    
    tryagainprompt proc near
        mov dx,1514h
        call setrc
        lea dx,tryagainmsg
        call display
        call key     
        ret
    tryagainprompt endp
    
    promptnumber proc near
        mov dx,0800h
        call setrc
        lea dx,optnumber
        call display
        call key
        ret
    promptnumber endp
    
    nextline proc near
        mov dl,0ah
        call showchar
        mov dl,0dh
        call showchar
        ret
    nextline endp
    
    changecolor proc near
        
        blue:
            cmp al,'1'
            jne green 
            mov bh,10h
            jmp changedcolor
        green:
            cmp al,'2'
            jne cyan
            mov bh,20h
            jmp changedcolor
        cyan:
            cmp al,'3'
            jne red
            mov bh,30h
            jmp changedcolor
        red:
            cmp al,'4'
            jne magenta
            mov bh,40h
            jmp changedcolor 
        magenta:
            cmp al,'5'
            jne brown
            mov bh,50h
            jmp changedcolor
        brown:
            cmp al,'6'
            jne lightgray
            mov bh,60h
            jmp changedcolor
        lightgray:
            cmp al,'7'
            jne darkgray
            mov bh,70h
            jmp changedcolor
        darkgray:
            cmp al,'8'
            jne lightblue
            mov bh,080h
            jmp changedcolor
        lightblue:
            cmp al,'9'
            jne lightgreen
            mov bh,090h
            jmp changedcolor
        lightgreen:
            cmp al,'a'
            jne lightcyan
            mov bh,0a0h
            jmp changedcolor
        lightcyan:
            cmp al,'b'
            jne lightred
            mov bh,0b0h
            jmp changedcolor
        lightred:
            cmp al,'c'
            jne lightmagenta
            mov bh,0c0h
            jmp changedcolor
        lightmagenta:
            cmp al,'d'
            jne yellow
            mov bh,0d0h
            jmp changedcolor
        yellow:
            cmp al,'e'
            jne white
            mov bh,0e0h
            jmp changedcolor
        white:
            mov bh,0f0h
        
        changedcolor:
            ret
    changecolor endp


    firstoption proc near
        mov dx,051ch
        call setrc
        lea dx,firstname
        call display
         
        mov dx,091ch
        call setrc
        lea dx,alph
        call display
        call key
        
        cmp al,'a'
        je avowel
        cmp al,'e'
        je avowel
        cmp al,'i'
        je avowel
        cmp al,'o'
        je avowel
        cmp al,'u'
        je avowel
        cmp al,'A'
        je avowel
        cmp al,'E'
        je avowel
        cmp al,'I'
        je avowel
        cmp al,'O'
        je avowel
        cmp al,'U'
        je avowel
        
        cmp al,'A'
        jl notletter
        
        cmp al,'z'
        jg notletter
        
        cmp al,'Z'
        jle aconson
        cmp al,'a'
        jge aconson
        
        jmp notletter 
        
        aconson:
            mov dx,0e1ch
            call setrc
            lea dx,conson
            call display
            jmp firstfinish
        
        avowel:
            mov dx,0e1eh
            call setrc
            lea dx,vowel
            call display
            jmp firstfinish
            
        notletter:
            mov dx,0e1bh
            call setrc
            lea dx,notaletter
            call display     
        
        firstfinish:
            ret
            
    firstoption endp
    
    secondoption proc near
        
        mov dx,0110h
        call setrc
        lea dx,secondname
        call display
        
        mov dx,0304h
        call setrc
        lea dx,entermessage
        call display
        
        mov dx,0404h
        call setrc
        lea dx,stringinp
        call display
        
        xor si,si
        secondinput:
            call key
            mov secondinputstorage[si],al
            inc si
            cmp si,70
            je secondinputfinished
            
            cmp al,0dh
            jne secondinput
            
            dec si
        secondinputfinished:    
            mov bx,si
            
            mov dx,0a04h
            call setrc
            lea dx,output
            call display
            
        xor si,si
        secondtranslate:
            cmp secondinputstorage[si],'Z'
            jle secondlowercase
            
            seconduppercase:    
                sub secondinputstorage[si], 20h
                jmp secondrecompare
        
            secondlowercase:
                add secondinputstorage[si], 20h
        
            secondrecompare:
                mov dl,secondinputstorage[si]
                call showchar
                inc si
                cmp si,bx
                jne secondtranslate
    
        ret
        
    secondoption endp
    
    thirdoption proc near
        
        mov dx,0120h
        call setrc
        lea dx,thirdname
        call display
        
        mov dx,0304h
        call setrc
        lea dx,entermessage
        call display
        
        mov dx,0404h
        call setrc
        lea dx,nameinput
        call display
            
        xor si,si
        nameinpt:
            call key
            mov thirdnameinp[si], al
            inc si
            cmp si,50
            je nameinptfinished
                
            cmp al,0dh
            jne nameinpt
            
            dec si
            mov thirdnameinp[si], '$'
            
        nameinptfinished:
            mov dx,0504h
            call setrc
            lea dx,ageinput
            call display
                
        xor si,si
        ageinpt:
            call key
            mov thirdageinp[si], al
            inc si
            cmp si,4
            je ageinptfinished
                
            cmp al,0dh
            jne ageinpt
            
            dec si
            mov thirdageinp[si], '$'
        ageinptfinished:
            mov dx,0604h
            call setrc
            lea dx,courseinput
            call display
                
        xor si,si
        courseinpt:
            call key
            mov thirdcourseinp[si], al
            inc si
            cmp si,12
            je courseinptfinished
                
            cmp al,0dh
            jne courseinpt
            
            dec si
            mov thirdcourseinp[si], '$'
        courseinptfinished:
            mov dx,0704h
            call setrc
            lea dx,addressinput
            call display
                
        xor si,si
        addressinpt:
            call key
            mov thirdaddressinp[si], al
            inc si
            cmp si,70
            je infooutput
                
            cmp al,0dh
            jne addressinpt
            
            dec si
            mov thirdaddressinp[si], '$'
                
        infooutput:
                mov dx,0b04h
                call setrc
                lea dx, helloname
                call display
                lea dx,thirdnameinp
                call display
                
                mov dx,0c04h
                call setrc
                lea dx, helloage
                call display
                
                lea dx,thirdageinp
                call display
                
                mov dl,20h
                call showchar
                lea dx,helloage2
                call display
                
                mov dx,0d04h
                call setrc
                lea dx, hellocourse
                call display
                lea dx,thirdcourseinp
                call display
               
                mov dx,0e04h
                call setrc
                lea dx, helloaddress
                call display
                lea dx, thirdaddressinp
                call display 
                  
        ret
    thirdoption endp
    
    fourthoption proc near
        
        mov dx,0120h
        call setrc
        lea dx,fourthname
        call display
        
        mov dx,0304h
        call setrc
        lea dx,entermessage
        call display
            
        mov dx,0404h
        call setrc
        lea dx,stringinp
        call display
                      
        xor si,si
        fourthinputs:
            call key
            mov fourthinputstorage[si],al
            inc si
            
            cmp si,70
            je fourthinputfinished
                
            cmp al,0dh
            jne fourthinputs
            
            dec si
        fourthinputfinished:                  
            mov dx,0b04h
            call setrc
            lea dx,output
            call display
            dec si
                          
        fourthoutputs:
            mov dl,fourthinputstorage[si]
            call showchar
            dec si
            jge fourthoutputs
        ret
    fourthoption endp
    
    fifthoption proc near
        
        mov dx,0203h
        call setrc
        lea dx, fifthname
        call display
        
        mov dx,0400h
        call setrc
        lea dx,flagopt1
        call display
        
        mov dx,0500h
        call setrc
        lea dx,flagopt2
        call display
        
        mov dx,0600h
        call setrc
        lea dx,flagopt3
        call display
        
        mov dx,0700h
        call setrc
        lea dx,flagopt4
        call display
        
        mov dx,0800h
        call setrc
        lea dx,flagopt5
        call display
        
        mov dx,0900h
        call setrc
        lea dx,flagopt6
        call display
        
        mov dx,0a00h
        call setrc
        lea dx,flagopt7
        call display
        
        mov dx,0b00h
        call setrc
        lea dx,flagopt8
        call display
        
        mov dx,0c00h
        call setrc
        lea dx,flagopt9
        call display
        
        mov dx,0d00h
        call setrc
        lea dx,optmainmenu
        call display
        
        mov dx,0e00h
        call setrc
        lea dx,choice
        call display
        call key
        mov ah,06h
        mov al,00h
        
        armenia:
            cmp al, '1'
            jne botswana
        
            mov cx,0018h
            mov dx,054fh
            mov bh,44h
            int 10h
        
            mov cx,0618h
            mov dx,0c4fh
            mov bh,11h
            int 10h
        
            mov cx,0d18h
            mov dx,134fh
            mov bh,60h
            int 10h
        
            jmp fifthfinish  
        
        botswana:
            cmp al, '2'
            jne colombia
        
            mov cx,0018h
            mov dx,054fh
            mov bh,0b0h
            int 10h
        
            mov cx,0618h
            mov dx,074fh
            mov bh,0f0h
            int 10h
        
            mov cx,0b18h
            mov dx,0c4fh
            mov bh,0f0h
            int 10h
        
            mov cx,0d18h
            mov dx,134fh
            mov bh,0b0h
            int 10h
        
            jmp fifthfinish 
        
        colombia:
            cmp al, '3'
            jne denmark
     
            mov cx,0018h
            mov dx,094fh
            mov bh,0e0h
            int 10h
        
            mov cx,0a18h
            mov dx,0e4fh
            mov bh,11h
            int 10h
        
            mov cx,0f18h
            mov dx,134fh
            mov bh,0c0h
            int 10h
        
            jmp fifthfinish 
                  
        denmark:
            cmp al, '4'
            jne finland
        
            mov cx,0018h
            mov dx,0729h
            mov bh,0c0h
            int 10h
     
            mov cx,0b18h
            mov dx,1329h
            mov bh,0c0h
            int 10h
        
            mov cx,0818h
            mov dx,0a4fh
            mov bh,0f0h
            int 10h
        
            mov cx,002ah
            mov dx,132eh
            mov bh,0f0h
            int 10h
        
            mov cx,002fh
            mov dx,074fh
            mov bh,0c0h
            int 10h
        
            mov cx,0b2fh
            mov dx,134fh
            mov bh,0c0h
            int 10h
        
            jmp fifthfinish
              
        finland:
            cmp al, '5'
            jne gambia
        
            mov cx,0018h
            mov dx,0628h
            mov bh,0f0h
            int 10h
        
            mov cx,0c18h
            mov dx,1328h
            mov bh,0f0h
            int 10h
                
            mov cx,0718h
            mov dx,0b4fh
            mov bh,090h
            int 10h
                          
            mov cx,0029h
            mov dx,1330h
            mov bh,090h
            int 10h
        
            mov cx,0030h
            mov dx,064fh
            mov bh,0f0h
            int 10h
        
            mov cx,0c30h
            mov dx,134fh
            mov bh,0f0h
            int 10h
        
            jmp fifthfinish
                
        gambia:
            cmp al, '6'
            jne greece
        
            mov cx,0018h
            mov dx,054fh
            mov bh,0c0h
            int 10h
        
            mov cx,0618h
            mov dx,064fh
            mov bh,0f0h
            int 10h
        
            mov cx,0718h
            mov dx,0b4fh
            mov bh,090h
            int 10h
        
            mov cx,0c18h
            mov dx,0c4fh
            mov bh,0f0h
            int 10h
        
            mov cx,0d18h
            mov dx,134fh
            mov bh,020h
            int 10h
        
            jmp fifthfinish
        
        greece:
            cmp al, '7'
            jne mauritius
        
            mov cx,0118h
            mov dx,024fh
            mov bh,0b0h
            int 10h 
        
            mov cx,0318h
            mov dx,0427h
            mov bh,0b0h
            int 10h
            mov cx,0328h
            mov dx,044fh
            mov bh,0f0h
            int 10h
        
            mov cx,0518h
            mov dx,0627h
            mov bh,0f0h
            int 10h
            mov cx,0528h
            mov dx,064fh
            mov bh,0b0h
            int 10h
        
            mov cx,0718h
            mov dx,0827h
            mov bh,0b0h
            int 10h
            mov cx,0728h
            mov dx,084fh
            mov bh,0f0h
            int 10h
        
            mov cx,0918h
            mov dx,0a4fh
            mov bh,0b0h
            int 10h
        
            mov cx,011eh
            mov dx,0a20h
            mov bh,0f0h
            int 10h
        
            mov cx,0b18h
            mov dx,0c4fh
            mov bh,0f0h
            int 10h
        
            mov cx,0d18h
            mov dx,0e4fh
            mov bh,0b0h
            int 10h
        
            mov cx,0f18h
            mov dx,104fh
            mov bh,0f0h
            int 10h
            
            mov cx,1118h
            mov dx,124fh
            mov bh,0b0h
            int 10h
        
            jmp fifthfinish
        
        mauritius:
            cmp al, '8'
            jne norway
        
            mov cx,0018h
            mov dx,044fh
            mov bh,040h
            int 10h
        
            mov cx,0518h
            mov dx,094fh
            mov bh,090h
            int 10h
        
            mov cx,0a18h
            mov dx,0e4fh
            mov bh,0e0h
            int 10h
        
            mov cx,0f18h
            mov dx,134fh
            mov bh,020h
            int 10h
        
            jmp fifthfinish
        
        norway:
            cmp al, '9'
            jne fifthfinish
        
            mov cx,0018h
            mov dx,0628h
            mov bh,0c0h
            int 10h
        
            mov cx,0c18h
            mov dx,1328h
            mov bh,0c0h
            int 10h
                
            mov cx,0718h
            mov dx,0b4fh
            mov bh,0f0h
            int 10h
                          
            mov cx,0029h
            mov dx,1330h
            mov bh,0f0h
            int 10h
        
            mov cx,0818h
            mov dx,0a4fh
            mov bh,090h
            int 10h
        
            mov cx,002ah
            mov dx,132eh
            mov bh,090h
            int 10h
        
            mov cx,0030h
            mov dx,064fh
            mov bh,0c0h
            int 10h
        
            mov cx,0c30h
            mov dx,134fh
            mov bh,0c0h
            int 10h
     
        fifthfinish:
            call resetcursor   
            ret
    
    fifthoption endp
    
    sixthoption proc near
        
        mov dx,0120h
        call setrc
        lea dx,sixthname
        call display
        
        mov dx,0406h
        call setrc
        lea dx,alphaopt1
        call display
        
        mov dx,0506h
        call setrc
        lea dx,alphaopt2
        call display
        
        mov dx,0606h
        call setrc
        lea dx,alphaopt3
        call display
        
        mov dx,0706h
        call setrc
        lea dx,optmainmenu
        call display
        
        mov dx,0906h
        call setrc
        lea dx,choice
        call display
        call key
        
        alphaascend:
            cmp al,'1'
            jne alphadescend
            
            mov dx,0c06h
            call setrc
            lea dx,output
            call display
            
            mov bl,'A'
            ascend:
                mov dl,bl
                call showchar
                
                add dl,20h
                call showchar
                
                mov dl,20h
                call showchar
              
                inc bl
                cmp bl,5bh
                jne ascend
            
            jmp sixthfinish
        
        alphadescend:
            cmp al,'2'
            jne alphaboomerang
            
            mov dx,0c06h
            call setrc
            lea dx,output
            call display
            
            mov bl,'Z'
            descend:
                mov dl,bl
                call showchar
                
                add dl,20h
                call showchar
                
                mov dl,20h
                call showchar
                
                dec bl
                cmp bl,40h
                jne descend
            
            jmp sixthfinish
            
        alphaboomerang:
            cmp al,'3'
            jne sixthfinish
            alphaboomerangletterinput:
                mov dx,0a06h
                call setrc
                lea dx,alph
                call display
                call key
                mov bl,al
                
                cmp al,'A'
                jl alphaboomerangletterinput
                je showlettera
                
                cmp al,'z'
                jg alphaboomerangletterinput
                
                
                cmp al,'Z'
                jle boomerangstart
                
                cmp al,'a'
                je showlettera
                jg boomerangstart
                
                jmp alphaboomerangletterinput
                
                boomerangstart:
                    mov dx,0c06h
                    call setrc
                    lea dx,output
                    call display
                    
                    mov dl,bl
                    inc bl
                    
                    boomerangdesc:
                        call showchar
                        dec dl
                        
                        cmp dl,41h
                        je boomerangasc
                        
                        cmp dl,61h
                        je boomerangasc
                        
                        jmp boomerangdesc
                        
                    boomerangasc:
                        call showchar
                        inc dl
                        cmp dl,bl
                        jne boomerangasc
                    
                    jmp sixthfinish
                
                showlettera:
                    mov dx,0c06h
                    call setrc
                    lea dx,output
                    call display
                    
                    mov dl,bl
                    call showchar
               
        sixthfinish: 
            ret
    sixthoption endp
    
    seventhoption proc near
        
        mov dx,011dh
        call setrc
        lea dx,seventhname
        call display
        
        mov dx,0300h
        call setrc
        lea dx,triangleopt1
        call display
        
        mov dx,0400h
        call setrc
        lea dx,triangleopt2
        call display
        
        mov dx,0500h
        call setrc
        lea dx,optmainmenu
        call display
        
        mov dx,0700h
        call setrc
        lea dx,choice
        call display
        call key    
        
        upright:
            cmp al,'1'
            jne inverted
            uprightprompt:
                call promptnumber
                
                cmp al,'1'
                jl uprightprompt
                
                cmp al,'9'
                jg uprightprompt
                
            mov bl,al
            
            mov bh,00h
            mov ch,01h
            sub bl,30h
            mov dh,bl
            
            call nextline
            
            uprightnextline:
                call nextline
                
                uprightrepeat:
                    dec bl
                    mov dl,20h
                    call showchar
                    cmp bl,00h
                    jne uprightrepeat
                
                dec dh
                mov bl,dh
                
                inc bh
                mov cl,ch
                inc ch
                inc ch
                
                uprightast:
                    mov dl,'*'
                    call showchar
                    dec cl
                    jnz uprightast
                
                cmp dh,00h
                jne uprightnextline
                    
            jmp seventhfinish
            
        inverted:
            cmp al,'2'
            jne seventhfinish
            invertedprompt:
                call promptnumber
            
                cmp al,'1'
                jl invertedprompt
                
                cmp al,'9'
                jg invertedprompt
            mov bl,al
            
            sub bl,30h
            mov dh,bl
            mov bh,00h
            
            mov ch,bl
            add ch,ch
            dec ch
            
            call nextline
            
            invertednextline:
                inc bh
                call nextline
                
                xor bl,bl
                invertedrepeat:
                    inc bl
                    mov dl,20h
                    call showchar
                    cmp bl,bh
                    jne invertedrepeat
                    
                dec dh
                mov bl,bh
                mov cl,ch
                dec ch
                dec ch
                
                invertedast:
                    mov dl,'*'
                    call showchar
                    dec cl
                    jnz invertedast
                    
                cmp dh,00h
                jne invertednextline
            
            jmp seventhfinish
            
        seventhfinish:
            call resetcursor
            ret
    seventhoption endp
    
    eighthoption proc near
        
        mov dx,0116h
        call setrc
        lea dx,eighthname
        call display
        
        mov dx,0404h
        call setrc
        lea dx,inptwenty
        call display
        
        mov cl,14h
        inploops:
            call key
            
            mov dx,20h
            call showchar
            
            dec cl
            jnz inploops        
        
        ret
    eighthoption endp
    
    ninthoption proc near
        
        mov dx,0210h
        call setrc
        lea dx,ninthname
        call display
        
        mov dx,0710h
        call setrc
        lea dx,shapeopt1
        call display
            
        mov dx,0810h
        call setrc
        lea dx,shapeopt2
        call display
            
        mov dx,0910h
        call setrc
        lea dx,shapeopt3
        call display
            
        mov dx,0a10h
        call setrc
        lea dx,shapeopt4
        call display
            
        mov dx,0b10h
        call setrc
        lea dx,shapeopt5
        call display
        
        mov dx,0c10h
        call setrc
        lea dx,optmainmenu
        call display
            
        mov dx,0d10h
        call setrc
        lea dx,choice
        call display
        call key
        
        cmp al,'x'
        je ninthfinish
            
        mov bl,al
            
        mov dx,0228h
        call setrc
        lea dx,coloropt1
        call display
            
        mov dx,0328h
        call setrc
        lea dx,coloropt2
        call display
            
        mov dx,0428h
        call setrc
        lea dx,coloropt3
        call display
            
        mov dx,0528h
        call setrc
        lea dx,coloropt4
        call display
            
        mov dx,0628h
        call setrc
        lea dx,coloropt5
        call display
            
        mov dx,0728h
        call setrc
        lea dx,coloropt6
        call display
            
        mov dx,0828h
        call setrc
        lea dx,coloropt7
        call display
            
        mov dx,0928h
        call setrc
        lea dx,coloropt8
        call display
            
        mov dx,0a28h
        call setrc
        lea dx,coloropt9
        call display
            
        mov dx,0b28h
        call setrc
        lea dx,coloropt10
        call display
            
        mov dx,0c28h
        call setrc
        lea dx,coloropt11
        call display
            
        mov dx,0d28h
        call setrc
        lea dx,coloropt12
        call display
            
        mov dx,0e28h
        call setrc
        lea dx,coloropt13
        call display
            
        mov dx,0f28h
        call setrc
        lea dx,coloropt14
        call display
        
        mov dx,1028h
        call setrc
        lea dx,coloropt15
        call display
        
        mov dx,1128h
        call setrc
        lea dx,optmainmenu
        call display
            
        mov dx,1228h
        call setrc
        lea dx,choice
        call display
        call key
        
        cmp al,'x'
        je ninthfinish
         
        call cls
        call changecolor
        mov ah,06h      
        mov al,00h
         
        circle:
             cmp bl,'1'
             jne triangle
             
             mov cx,0524h
             mov dx,0529h
             int 10h
                        
             mov cx,0621h
             mov dx,062ch
             int 10h
                    
             mov cx,071fh
             mov dx,082eh
             int 10h
                        
             mov cx,091dh
             mov dx,0c30h
             int 10h
                        
             mov cx,0d1fh
             mov dx,0e2eh
             int 10h
                        
             mov cx,0f21h
             mov dx,0f2ch
             int 10h
                        
             mov cx,1024h
             mov dx,1029h
             int 10h
                 
             jmp ninthfinish
         triangle:
             cmp bl,'2'
             jne square
             
             mov cx,0526h
             mov dx,0526h
             int 10h
                        
             triangleloop:
                 inc ch
                 inc dh
                 dec cl
                 inc dl
                 int 10h
                 cmp ch,10h
                 jne triangleloop
                    
             jmp ninthfinish
         square:
             cmp bl,'3'
             jne oval
                        
             mov cx,051dh
             mov dx,1030h
             int 10h
                        
             jmp ninthfinish
         oval:
             cmp bl,'4'
             jne rhombus
             
             mov cx,0521h
             mov dx,052ch
             int 10h
                        
             mov cx,061ch
             mov dx,0631h
             int 10h
                    
             mov cx,0719h
             mov dx,0734h
             int 10h
                        
             mov cx,0817h
             mov dx,0836h
             int 10h
                        
             mov cx,0915h
             mov dx,0c38h
             int 10h
                        
             mov cx,0d17h
             mov dx,0d36h
             int 10h
                        
             mov cx,0e19h
             mov dx,0e34h
             int 10h
                        
             mov cx,0f1ch
             mov dx,0f31h
             int 10h
             
             mov cx,1021h
             mov dx,102ch
             int 10h
                 
             jmp ninthfinish
         rhombus:
             cmp bl,'5'
             jne ninthfinish
                        
             mov cx,0526h
             mov dx,0527h
             int 10h
                        
             rhombustop:
                 inc ch
                 inc dh
                 dec cl
                 dec cl
                 inc dl
                 inc dl
                 int 10h
                 cmp ch,0ah
                 jne rhombustop
                        
             rhombusbottom:
                 inc ch
                 inc dh
                 inc cl
                 inc cl
                 dec dl
                 dec dl
                 int 10h
                 cmp ch,10h
                 jne rhombusbottom   
         
        ninthfinish:
            call resetcursor
            ret
    ninthoption endp
    
    tenthoption proc near
        
        mov dx,0116h
        call setrc
        lea dx,tenthname
        call display    
        
        xor ah,ah
        int 1Ah
        rol cx,8
        xor dx,cx
        add al,dl
        
        mov bl,21
        mul bl
        add al,31
        mov cl,10
        xor ah,ah
        div cl
        mov randomnumber,ah
        
        call resetcursor
            
        startguess:
            mov dx,0919h
            call setrc
            lea dx,guessing
            call display
            call key
            
            sub al,30h
            cmp al,randomnumber
            je correctgues
            
        incorrectgues:
            mov dx,0e18h
            call setrc
            lea dx,incorrectguess
            call display
            call startguess
            
        correctgues:
            mov dx,0e16h
            call setrc
            lea dx,correctguess
            call display
        
        ret
    tenthoption endp

cseg ends
end main